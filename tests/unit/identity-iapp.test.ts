import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getUserMock, getAdminMock } = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  getAdminMock: vi.fn(),
}));

vi.mock('@/lib/supabase/v1', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser: getUserMock } }),
  createSupabaseAdminClient: () => getAdminMock(),
}));

import { POST as iappVerifyPost } from '@/app/api/v1/identity/iapp/verify/route';
import { POST as createIdentitySession } from '@/app/api/v1/identity/sessions/route';
import {
  evaluateAge20Plus,
  isValidThaiNationalId,
  normalizeBirthdateToIso,
  normalizeThaiNationalId,
} from '@/modules/identity/data-minimization';
import {
  MAX_KYC_IMAGE_BYTES,
  matchesKycImageMagicBytes,
  readIappConfig,
  validateKycImageUpload,
  verifyWithIapp,
  type ValidatedKycImage,
} from '@/modules/identity/iapp';
import { evaluateIdentityVerificationReadiness } from '@/modules/identity/readiness';
import type { SupabaseAdminLike } from '@/modules/identity/service';

const PEPPER = 'iapp-test-pepper-secret-value-54321';
const USER_ID = '11111111-1111-4111-8111-111111111111';
const VALID_THAI_ID = '1101700203450';
const SECOND_VALID_THAI_ID = '1234567890121';
const INVALID_CHECKDIGIT_ID = '1101700203451';

const FULL_IAPP_ENV = {
  IDENTITY_VERIFICATION_MODE: 'iapp',
  IAPP_API_KEY: 'iapp-api-key-test',
  IAPP_API_BASE_URL: 'https://api.iapp.co.th',
  IAPP_FACE_MATCH_THRESHOLD: '37',
  IAPP_LIVENESS_MIN_SCORE: '0.7',
  IDENTITY_HASH_PEPPER: PEPPER,
} as const;

const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50,
]);

function makeValidatedImage(field: string): ValidatedKycImage {
  return {
    bytes: new Uint8Array(JPEG_BYTES),
    mimeType: 'image/jpeg',
    filename: `${field}.jpg`,
  };
}

function createInMemorySupabaseAdmin() {
  const vault = new Map<string, Record<string, unknown>>();
  const verifications: Record<string, unknown>[] = [];
  const auditLogs: Record<string, unknown>[] = [];

  const admin = {
    schema: () => ({
      from: () => ({
        select: () => {
          const filters: Array<(row: Record<string, unknown>) => boolean> = [];
          const chain = {
            eq: (col: string, val: unknown) => {
              filters.push((row) => row[col] === val);
              return chain;
            },
            neq: (col: string, val: unknown) => {
              filters.push((row) => row[col] !== val);
              return chain;
            },
            limit: () => chain,
            maybeSingle: async () => {
              const match = Array.from(vault.values()).find((row) =>
                filters.every((fn) => fn(row)),
              );
              return { data: match ?? null, error: null };
            },
          };
          return chain;
        },
        upsert: async (row: Record<string, unknown>) => {
          const key = String(row.user_id);
          vault.set(key, { ...(vault.get(key) ?? {}), ...row });
          return { data: null, error: null };
        },
      }),
    }),
    from: (table: string) => {
      if (table === 'identity_verifications') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  order: () => ({
                    limit: () => ({
                      maybeSingle: async () => ({ data: null, error: null }),
                    }),
                  }),
                }),
              }),
            }),
          }),
          insert: async (row: Record<string, unknown>) => {
            verifications.push(row);
            return { data: null, error: null };
          },
        };
      }
      if (table === 'audit_logs') {
        return {
          insert: async (row: Record<string, unknown>) => {
            auditLogs.push(row);
            return { data: null, error: null };
          },
        };
      }
      if (table === 'respondent_profiles') {
        return {
          update: () => ({
            eq: async () => ({ data: null, error: null }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  } as unknown as SupabaseAdminLike;

  return { admin, vault, verifications, auditLogs };
}

describe('iApp v3 Embedded eKYC — Readiness, Thai ID/BE DOB, Upload Security, Pipeline & Route', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getUserMock.mockResolvedValue({ data: { user: { id: USER_ID } }, error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe('Readiness checks (mode=iapp)', () => {
    it('returns disabled when IAPP_API_KEY or IDENTITY_HASH_PEPPER is missing', () => {
      const missing = evaluateIdentityVerificationReadiness({
        IDENTITY_VERIFICATION_MODE: 'iapp',
      });
      expect(missing.enabled).toBe(false);
      expect(missing.mode).toBe('iapp');
      expect(missing.isThaiDConnected).toBe(false);
      expect(missing.flowType).toBe('embedded');
      expect(missing.reasonCode).toBe('iapp_credentials_missing');
      expect(missing.missingRequirements).toEqual(
        expect.arrayContaining(['IAPP_API_KEY', 'IDENTITY_HASH_PEPPER']),
      );
    });

    it('returns enabled embedded readiness when iApp credentials and pepper are configured', () => {
      const ready = evaluateIdentityVerificationReadiness(FULL_IAPP_ENV);
      expect(ready.enabled).toBe(true);
      expect(ready.mode).toBe('iapp');
      expect(ready.isThaiDConnected).toBe(false);
      expect(ready.flowType).toBe('embedded');
      expect(ready.providerLabel).toBe('iApp eKYC');
      expect(ready.reasonCode).toBeNull();
      expect(ready.missingRequirements).toEqual([]);
    });

    it('returns embedded upload endpoint from POST /api/v1/identity/sessions in iapp mode', async () => {
      for (const [k, v] of Object.entries(FULL_IAPP_ENV)) {
        vi.stubEnv(k, v);
      }
      const res = await createIdentitySession(
        new Request('http://localhost:3000/api/v1/identity/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ callbackUrl: 'http://localhost:3000/kyc' }),
        }),
      );
      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.ok).toBe(true);
      expect(json.data).toEqual({
        mode: 'iapp',
        flowType: 'embedded',
        uploadEndpoint: '/api/v1/identity/iapp/verify',
        isMock: false,
      });
    });
  });

  describe('Thai 13-digit national ID checksum validation', () => {
    it('accepts valid Mod-11 Thai national IDs (plain, hyphenated, and Thai numerals)', () => {
      expect(isValidThaiNationalId(VALID_THAI_ID)).toBe(true);
      expect(isValidThaiNationalId('1-1017-00203-45-0')).toBe(true);
      expect(isValidThaiNationalId('๑-๑๐๑๗-๐๐๒๐๓-๔๕-๐')).toBe(true);
      expect(normalizeThaiNationalId('๑-๑๐๑๗-๐๐๒๐๓-๔๕-๐')).toBe(VALID_THAI_ID);
      expect(isValidThaiNationalId(SECOND_VALID_THAI_ID)).toBe(true);
    });

    it('rejects invalid check digits, wrong lengths, and repeated-digit IDs', () => {
      expect(isValidThaiNationalId(INVALID_CHECKDIGIT_ID)).toBe(false);
      expect(isValidThaiNationalId('1234567890120')).toBe(false);
      expect(isValidThaiNationalId('1111111111111')).toBe(false);
      expect(isValidThaiNationalId('123456789012')).toBe(false);
      expect(isValidThaiNationalId('')).toBe(false);
      expect(isValidThaiNationalId(null)).toBe(false);
    });
  });

  describe('Thai Buddhist Era (พ.ศ.) to CE birthdate parsing and minimum age 20 boundary', () => {
    it('converts Thai Buddhist Era dates (named month, slash, ISO, Thai digits) to Gregorian ISO', () => {
      expect(normalizeBirthdateToIso('15 ม.ค. 2545', 2026)).toBe('2002-01-15');
      expect(normalizeBirthdateToIso('15 มกราคม 2545', 2026)).toBe('2002-01-15');
      expect(normalizeBirthdateToIso('๑๕ ม.ค. ๒๕๔๕', 2026)).toBe('2002-01-15');
      expect(normalizeBirthdateToIso('2545-01-15', 2026)).toBe('2002-01-15');
      expect(normalizeBirthdateToIso('15/01/2545', 2026)).toBe('2002-01-15');
      expect(normalizeBirthdateToIso('22 Mar. 1957', 2026)).toBe('1957-03-22');
      expect(normalizeBirthdateToIso('31 ก.พ. 2545', 2026)).toBeNull();
    });

    it('enforces exact age 19 vs age 20 boundary for Thai BE birthdates', () => {
      const now = new Date('2026-12-30T00:00:00Z');
      // 30 ธ.ค. 2549 => 2006-12-30 => exact 20th birthday -> allowed
      expect(evaluateAge20Plus('30 ธ.ค. 2549', now)).toEqual({
        isAge20Plus: true,
        birthYear: 2006,
      });
      // 31 ธ.ค. 2549 => 2006-12-31 => still 19 -> rejected
      expect(evaluateAge20Plus('31 ธ.ค. 2549', now)).toEqual({
        isAge20Plus: false,
        birthYear: 2006,
      });
      // 15 ม.ค. 2545 => 2002-01-15 => age 24 -> allowed
      expect(evaluateAge20Plus('15 ม.ค. 2545', now)).toEqual({
        isAge20Plus: true,
        birthYear: 2002,
      });
    });
  });

  describe('Image upload validation (MIME, size <= 5MB, magic bytes)', () => {
    it('accepts valid JPEG, PNG, and WebP images with genuine magic bytes', async () => {
      const jpegRes = await validateKycImageUpload(
        new File([JPEG_BYTES], 'id.jpg', { type: 'image/jpeg' }),
        'idCardFront',
      );
      expect(jpegRes.ok).toBe(true);

      const pngRes = await validateKycImageUpload(
        new File([PNG_BYTES], 'selfie.png', { type: 'image/png' }),
        'selfie',
      );
      expect(pngRes.ok).toBe(true);

      const webpRes = await validateKycImageUpload(
        new File([WEBP_BYTES], 'id.webp', { type: 'image/webp' }),
        'idCardFront',
      );
      expect(webpRes.ok).toBe(true);
    });

    it('rejects unsupported MIME types, oversized files (> 5MB), empty files, and spoofed magic bytes', async () => {
      // Invalid MIME
      const pdfFile = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'doc.pdf', {
        type: 'application/pdf',
      });
      expect(await validateKycImageUpload(pdfFile, 'idCardFront')).toEqual({
        ok: false,
        reason: 'unsupported_image_mime',
      });

      const svgFile = new File(['<svg></svg>'], 'xss.svg', { type: 'image/svg+xml' });
      expect(await validateKycImageUpload(svgFile, 'selfie')).toEqual({
        ok: false,
        reason: 'unsupported_image_mime',
      });

      // Oversized (> 5 MB)
      const oversized = new Uint8Array(MAX_KYC_IMAGE_BYTES + 1);
      oversized.set(JPEG_BYTES, 0);
      expect(
        await validateKycImageUpload(
          new File([oversized], 'huge.jpg', { type: 'image/jpeg' }),
          'idCardFront',
        ),
      ).toEqual({ ok: false, reason: 'invalid_image_size' });

      // Empty file
      expect(
        await validateKycImageUpload(
          new File([], 'empty.jpg', { type: 'image/jpeg' }),
          'selfie',
        ),
      ).toEqual({ ok: false, reason: 'invalid_image_size' });

      // Bad magic bytes (HTML disguised as JPEG)
      const spoofed = new File(['<html>not a jpeg</html>'], 'fake.jpg', {
        type: 'image/jpeg',
      });
      expect(await validateKycImageUpload(spoofed, 'idCardFront')).toEqual({
        ok: false,
        reason: 'invalid_image_signature',
      });

      expect(matchesKycImageMagicBytes(PNG_BYTES, 'image/jpeg')).toBe(false);
    });
  });

  describe('verifyWithIapp()', () => {
    const config = readIappConfig(FULL_IAPP_ENV)!;

    it('passes when OCR (Thai BE DOB + valid ID), Passive Liveness, and Face Match all succeed', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id_number: '1-1017-00203-45-0',
              id_number_status: true,
              th_dob: '15 ม.ค. 2545',
              detection_score: 0.98,
            }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ predict: 'REAL', score: 0.94 }), { status: 200 }),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ matched: true, score: 86.5, threshold: 37 }), {
            status: 200,
          }),
        );

      const res = await verifyWithIapp(
        config,
        {
          userId: USER_ID,
          idCardFront: makeValidatedImage('idCardFront'),
          selfie: makeValidatedImage('selfie'),
        },
        fetchMock as unknown as typeof fetch,
      );

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.claims.provider).toBe('iapp');
        expect(res.claims.nationalId).toBe(VALID_THAI_ID);
        expect(res.claims.birthdate).toBe('2002-01-15');
        expect(res.metrics).toEqual({
          ocrConfidence: 0.98,
          livenessScore: 0.94,
          faceMatchScore: 86.5,
        });
      }
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it('returns liveness_failed when passive liveness predicts FAKE or falls below score threshold', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ id_number: VALID_THAI_ID, th_dob: '15 ม.ค. 2545' }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ predict: 'FAKE', score: 0.22 }), { status: 200 }),
        );

      const res = await verifyWithIapp(
        config,
        {
          userId: USER_ID,
          idCardFront: makeValidatedImage('idCardFront'),
          selfie: makeValidatedImage('selfie'),
        },
        fetchMock as unknown as typeof fetch,
      );

      expect(res).toMatchObject({ ok: false, rejectionReason: 'liveness_failed' });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('returns face_mismatch when face verification score is below threshold', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ id_number: VALID_THAI_ID, en_dob: '15 Jan 2002' }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ predict: 'REAL', score: 0.92 }), { status: 200 }),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ matched: false, score: 21.4, threshold: 37 }), {
            status: 200,
          }),
        );

      const res = await verifyWithIapp(
        config,
        {
          userId: USER_ID,
          idCardFront: makeValidatedImage('idCardFront'),
          selfie: makeValidatedImage('selfie'),
        },
        fetchMock as unknown as typeof fetch,
      );

      expect(res).toMatchObject({ ok: false, rejectionReason: 'face_mismatch' });
    });

    it('returns document_unreadable when OCR returns invalid Thai ID checksum or missing DOB', async () => {
      const badIdFetch = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({ id_number: INVALID_CHECKDIGIT_ID, th_dob: '15 ม.ค. 2545' }),
          { status: 200 },
        ),
      );
      const badIdRes = await verifyWithIapp(
        config,
        {
          userId: USER_ID,
          idCardFront: makeValidatedImage('idCardFront'),
          selfie: makeValidatedImage('selfie'),
        },
        badIdFetch as unknown as typeof fetch,
      );
      expect(badIdRes).toMatchObject({ ok: false, rejectionReason: 'document_unreadable' });
      expect(badIdFetch).toHaveBeenCalledTimes(1);

      const missingDobFetch = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ id_number: VALID_THAI_ID }), { status: 200 }),
      );
      const missingDobRes = await verifyWithIapp(
        config,
        {
          userId: USER_ID,
          idCardFront: makeValidatedImage('idCardFront'),
          selfie: makeValidatedImage('selfie'),
        },
        missingDobFetch as unknown as typeof fetch,
      );
      expect(missingDobRes).toMatchObject({
        ok: false,
        rejectionReason: 'document_unreadable',
      });
    });
  });

  describe('POST /api/v1/identity/iapp/verify', () => {
    it('returns 503 when iApp verification is disabled', async () => {
      vi.stubEnv('IDENTITY_VERIFICATION_MODE', 'disabled');
      const res = await iappVerifyPost(
        new Request('http://localhost:3000/api/v1/identity/iapp/verify', {
          method: 'POST',
        }),
      );
      expect(res.status).toBe(503);
      expect(res.headers.get('Cache-Control')).toBe('private, no-store');
      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.error.details.reason).toBe('identity_verification_disabled');
    });

    it('returns 401 when unauthenticated', async () => {
      for (const [k, v] of Object.entries(FULL_IAPP_ENV)) {
        vi.stubEnv(k, v);
      }
      const { admin } = createInMemorySupabaseAdmin();
      getAdminMock.mockReturnValue(admin);
      getUserMock.mockResolvedValue({ data: { user: null }, error: null });

      const form = new FormData();
      form.append('idCardFront', new File([JPEG_BYTES], 'id.jpg', { type: 'image/jpeg' }));
      form.append('selfie', new File([JPEG_BYTES], 'selfie.jpg', { type: 'image/jpeg' }));

      const res = await iappVerifyPost(
        new Request('http://localhost:3000/api/v1/identity/iapp/verify', {
          method: 'POST',
          body: form,
        }),
      );
      expect(res.status).toBe(401);
    });

    it('returns 400 on invalid image uploads (spoofed bytes or missing selfie)', async () => {
      for (const [k, v] of Object.entries(FULL_IAPP_ENV)) {
        vi.stubEnv(k, v);
      }
      const { admin } = createInMemorySupabaseAdmin();
      getAdminMock.mockReturnValue(admin);

      const badForm = new FormData();
      badForm.append(
        'idCardFront',
        new File(['not-a-jpeg'], 'spoof.jpg', { type: 'image/jpeg' }),
      );
      badForm.append('selfie', new File([JPEG_BYTES], 'selfie.jpg', { type: 'image/jpeg' }));

      const badRes = await iappVerifyPost(
        new Request('http://localhost:3000/api/v1/identity/iapp/verify', {
          method: 'POST',
          body: badForm,
        }),
      );
      expect(badRes.status).toBe(400);
      const badJson = await badRes.json();
      expect(badJson.error.details).toEqual({
        field: 'idCardFront',
        reason: 'invalid_image_signature',
      });

      const missingSelfie = new FormData();
      missingSelfie.append(
        'idCardFront',
        new File([JPEG_BYTES], 'id.jpg', { type: 'image/jpeg' }),
      );
      const missingRes = await iappVerifyPost(
        new Request('http://localhost:3000/api/v1/identity/iapp/verify', {
          method: 'POST',
          body: missingSelfie,
        }),
      );
      expect(missingRes.status).toBe(400);
      expect((await missingRes.json()).error.details).toEqual({
        field: 'selfie',
        reason: 'missing_image_file',
      });
    });

    it('returns 200 verified with zero raw PII or image bytes in response or storage', async () => {
      for (const [k, v] of Object.entries(FULL_IAPP_ENV)) {
        vi.stubEnv(k, v);
      }
      const { admin, vault, verifications, auditLogs } = createInMemorySupabaseAdmin();
      getAdminMock.mockReturnValue(admin);

      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id_number: VALID_THAI_ID,
              id_number_status: true,
              th_dob: '15 ม.ค. 2545',
            }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ predict: 'REAL', score: 0.95 }), { status: 200 }),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ matched: true, score: 88 }), { status: 200 }),
        );
      vi.stubGlobal('fetch', fetchMock);

      const form = new FormData();
      form.append('idCardFront', new File([JPEG_BYTES], 'id.jpg', { type: 'image/jpeg' }));
      form.append('selfie', new File([PNG_BYTES], 'selfie.png', { type: 'image/png' }));

      const res = await iappVerifyPost(
        new Request('http://localhost:3000/api/v1/identity/iapp/verify', {
          method: 'POST',
          body: form,
        }),
      );

      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('private, no-store');
      const json = await res.json();
      expect(json.ok).toBe(true);
      expect(json.data).toMatchObject({
        status: 'verified',
        isVerifiedByLiveProvider: true,
        provider: 'iapp',
        rejectionReason: null,
      });

      const responseStr = JSON.stringify(json);
      expect(responseStr).not.toContain(VALID_THAI_ID);
      expect(responseStr).not.toContain('2002-01-15');
      expect(responseStr).not.toContain('15 ม.ค. 2545');
      expect(responseStr).not.toContain('idCardFront');
      expect(responseStr).not.toContain('selfie');

      const storedStr = JSON.stringify({
        vault: Array.from(vault.values()),
        verifications,
        auditLogs,
      });
      expect(storedStr).not.toContain(VALID_THAI_ID);
      expect(storedStr).not.toContain('2002-01-15');
    });
  });
});
