import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getUserMock, getAdminMock } = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  getAdminMock: vi.fn(),
}));

vi.mock('@/lib/supabase/v1', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser: getUserMock } }),
  createSupabaseAdminClient: () => getAdminMock(),
}));

import { POST as createIdentitySession } from '@/app/api/v1/identity/sessions/route';
import { POST as diditWebhookPost } from '@/app/api/v1/identity/webhooks/didit/route';
import { minimizeVerifiedIdentityClaims } from '@/modules/identity/data-minimization';
import {
  canonicalizeDiditJson,
  createDiditSession,
  parseDiditDecision,
  readDiditConfig,
  verifyDiditWebhookSignature,
} from '@/modules/identity/didit';
import { evaluateIdentityVerificationReadiness } from '@/modules/identity/readiness';
import type { SupabaseAdminLike } from '@/modules/identity/service';

const PEPPER = 'didit-test-pepper-secret-value-12345';
const WEBHOOK_SECRET = 'didit-webhook-secret-value-98765';
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const VALID_THAI_ID = '1101700203450';

const FULL_DIDIT_ENV = {
  IDENTITY_VERIFICATION_MODE: 'didit',
  DIDIT_API_KEY: 'didit-api-key-test',
  DIDIT_WORKFLOW_ID: 'wf-thai-ekyc-v3',
  DIDIT_WEBHOOK_SECRET: WEBHOOK_SECRET,
  DIDIT_API_BASE_URL: 'https://verification.didit.me',
  IDENTITY_HASH_PEPPER: PEPPER,
} as const;

interface VaultRow {
  user_id: string;
  legal_verification_status: string;
  provider: string;
  provider_reference_hash?: string | null;
  duplicate_signal_hash?: string | null;
  is_mock: boolean;
  updated_at?: string | null;
}

interface VerificationRow {
  id: string;
  user_id: string;
  provider: string;
  provider_ref: string | null;
  environment: string;
  status: string;
  verified_at: string | null;
  expires_at: string | null;
  created_at: string;
}

function createInMemorySupabaseAdmin(initialVault: VaultRow[] = []) {
  const vault = new Map<string, VaultRow>(
    initialVault.map((row) => [row.user_id, { ...row }]),
  );
  const verifications: VerificationRow[] = [];
  const auditLogs: Record<string, unknown>[] = [];
  const profileUpdates: Array<{ userId: string; patch: Record<string, unknown> }> = [];
  let seq = 1;

  const vaultTable = {
    select: () => {
      const filters: Array<(row: VaultRow) => boolean> = [];
      const chain = {
        eq: (col: string, val: unknown) => {
          filters.push((row) => (row as unknown as Record<string, unknown>)[col] === val);
          return chain;
        },
        neq: (col: string, val: unknown) => {
          filters.push((row) => (row as unknown as Record<string, unknown>)[col] !== val);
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
    upsert: async (row: VaultRow) => {
      const existing = vault.get(row.user_id);
      vault.set(row.user_id, { ...(existing ?? {}), ...row });
      return { data: null, error: null };
    },
  };

  const publicFrom = (table: string) => {
    if (table === 'identity_verifications') {
      return {
        select: () => {
          const filters: Array<(row: VerificationRow) => boolean> = [];
          const chain = {
            eq: (col: string, val: unknown) => {
              filters.push(
                (row) => (row as unknown as Record<string, unknown>)[col] === val,
              );
              return chain;
            },
            order: () => chain,
            limit: () => chain,
            maybeSingle: async () => {
              const matches = verifications.filter((row) =>
                filters.every((fn) => fn(row)),
              );
              const latest = matches[matches.length - 1] ?? null;
              return { data: latest, error: null };
            },
          };
          return chain;
        },
        insert: async (row: Omit<VerificationRow, 'id' | 'created_at'>) => {
          verifications.push({
            ...row,
            id: `ver-${seq++}`,
            created_at: new Date().toISOString(),
          });
          return { data: null, error: null };
        },
        update: (patch: Partial<VerificationRow>) => ({
          eq: async (col: string, val: unknown) => {
            const idx = verifications.findIndex(
              (r) => (r as unknown as Record<string, unknown>)[col] === val,
            );
            if (idx >= 0) {
              verifications[idx] = { ...verifications[idx], ...patch };
            }
            return { data: null, error: null };
          },
        }),
      };
    }

    if (table === 'audit_logs') {
      return {
        insert: async (entry: Record<string, unknown>) => {
          auditLogs.push(entry);
          return { data: null, error: null };
        },
      };
    }

    if (table === 'respondent_profiles') {
      return {
        update: (patch: Record<string, unknown>) => ({
          eq: async (_col: string, userId: string) => {
            profileUpdates.push({ userId, patch });
            return { data: null, error: null };
          },
        }),
      };
    }

    throw new Error(`Unexpected table in test mock: ${table}`);
  };

  const admin = {
    schema: (name: string) => {
      if (name !== 'identity_vault') {
        throw new Error(`Unexpected schema: ${name}`);
      }
      return { from: () => vaultTable };
    },
    from: publicFrom,
  } as unknown as SupabaseAdminLike;

  return { admin, vault, verifications, auditLogs, profileUpdates };
}

function signDiditPayload(payload: Record<string, unknown>, secret = WEBHOOK_SECRET): string {
  const canonical = canonicalizeDiditJson(payload);
  return crypto.createHmac('sha256', secret).update(canonical, 'utf8').digest('hex');
}

describe('Didit v3 eKYC Provider — Readiness, Sessions, Webhook HMAC, Decision Parsing & Route', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getUserMock.mockResolvedValue({ data: { user: { id: USER_A } }, error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe('Readiness checks (mode=didit)', () => {
    it('returns disabled with missing requirements when Didit credentials or pepper are absent', () => {
      const missingAll = evaluateIdentityVerificationReadiness({
        IDENTITY_VERIFICATION_MODE: 'didit',
      });
      expect(missingAll.enabled).toBe(false);
      expect(missingAll.mode).toBe('didit');
      expect(missingAll.isThaiDConnected).toBe(false);
      expect(missingAll.flowType).toBe('hosted');
      expect(missingAll.reasonCode).toBe('didit_credentials_missing');
      expect(missingAll.missingRequirements).toEqual(
        expect.arrayContaining([
          'DIDIT_API_KEY',
          'DIDIT_WORKFLOW_ID',
          'DIDIT_WEBHOOK_SECRET',
          'IDENTITY_HASH_PEPPER',
        ]),
      );

      const badUrl = evaluateIdentityVerificationReadiness({
        ...FULL_DIDIT_ENV,
        DIDIT_API_BASE_URL: 'http://insecure.example.com',
      });
      expect(badUrl.enabled).toBe(false);
      expect(badUrl.missingRequirements).toContain('DIDIT_API_BASE_URL');
      expect(readDiditConfig({ ...FULL_DIDIT_ENV, DIDIT_API_BASE_URL: 'http://insecure.example.com' })).toBeNull();
    });

    it('returns enabled hosted Didit readiness with isThaiDConnected=false when fully configured', () => {
      const ready = evaluateIdentityVerificationReadiness(FULL_DIDIT_ENV);
      expect(ready.enabled).toBe(true);
      expect(ready.mode).toBe('didit');
      expect(ready.isThaiDConnected).toBe(false);
      expect(ready.flowType).toBe('hosted');
      expect(ready.providerLabel).toBe('Didit eKYC');
      expect(ready.reasonCode).toBeNull();
      expect(ready.missingRequirements).toEqual([]);
    });
  });

  describe('createDiditSession()', () => {
    it('sends expected x-api-key header and workflow_id/vendor_data/callback payload', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            session_id: 'didit-sess-001',
            url: 'https://verify.didit.me/session/didit-sess-001',
            status: 'Not Started',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const config = readDiditConfig(FULL_DIDIT_ENV)!;
      const result = await createDiditSession(
        config,
        {
          userId: USER_A,
          callbackUrl: 'https://tobdee.example.com/kyc?kyc_return=1',
          language: 'th',
        },
        fetchMock as unknown as typeof fetch,
      );

      expect(result).toEqual({
        sessionId: 'didit-sess-001',
        verificationUrl: 'https://verify.didit.me/session/didit-sess-001',
        status: 'Not Started',
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(calledUrl).toBe('https://verification.didit.me/v3/session/');
      expect(init.method).toBe('POST');
      expect((init.headers as Record<string, string>)['x-api-key']).toBe('didit-api-key-test');
      expect(JSON.parse(String(init.body))).toEqual({
        workflow_id: 'wf-thai-ekyc-v3',
        vendor_data: USER_A,
        callback: 'https://tobdee.example.com/kyc?kyc_return=1',
        language: 'th',
      });
    });

    it('creates hosted Didit session via POST /api/v1/identity/sessions with kyc_return=1 callback', async () => {
      for (const [k, v] of Object.entries(FULL_DIDIT_ENV)) {
        vi.stubEnv(k, v);
      }
      const { admin, verifications } = createInMemorySupabaseAdmin();
      getAdminMock.mockReturnValue(admin);

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            session_id: 'didit-sess-route-01',
            url: 'https://verify.didit.me/session/didit-sess-route-01',
            status: 'Not Started',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      vi.stubGlobal('fetch', fetchMock);

      const res = await createIdentitySession(
        new Request('http://localhost:3000/api/v1/identity/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ callbackUrl: 'http://localhost:3000/kyc' }),
        }),
      );

      expect(res.status).toBe(201);
      expect(res.headers.get('Cache-Control')).toBe('private, no-store');
      const json = await res.json();
      expect(json.ok).toBe(true);
      expect(json.data).toMatchObject({
        mode: 'didit',
        flowType: 'hosted',
        sessionId: 'didit-sess-route-01',
        authorizationUrl: 'https://verify.didit.me/session/didit-sess-route-01',
        isMock: false,
      });

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(String(init.body)).callback).toBe('http://localhost:3000/kyc?kyc_return=1');
      expect(verifications).toHaveLength(1);
      expect(verifications[0]).toMatchObject({
        user_id: USER_A,
        provider: 'didit',
        provider_ref: 'didit-sess-route-01',
        status: 'pending',
      });
    });
  });

  describe('verifyDiditWebhookSignature()', () => {
    it('passes for valid canonical sorted Unicode JSON HMAC-SHA256 within 300s window', () => {
      const now = 1_750_000_000;
      const payload = {
        status: 'Approved',
        vendor_data: USER_A,
        session_id: 'sess-unicode-1',
        decision: {
          note: 'ยืนยันตัวตนสำเร็จ — ไทย',
          a_field: 1,
        },
      };
      // Deliberately send pretty-printed / unsorted key order over the wire
      const rawBody = JSON.stringify(payload, null, 2);
      const signature = signDiditPayload(payload);

      const verified = verifyDiditWebhookSignature({
        rawBody,
        signatureHeader: signature,
        timestampHeader: String(now - 45),
        secret: WEBHOOK_SECRET,
        nowSeconds: now,
      });

      expect(verified.valid).toBe(true);
      if (verified.valid) {
        expect(verified.payload.session_id).toBe('sess-unicode-1');
      }
    });

    it('rejects tampered payload, stale or future timestamps (> 300s), and missing headers', () => {
      const now = 1_750_000_000;
      const payload = { session_id: 'sess-tamper-1', status: 'Approved', vendor_data: USER_A };
      const validSig = signDiditPayload(payload);

      // Tampered payload
      const tampered = verifyDiditWebhookSignature({
        rawBody: JSON.stringify({ ...payload, status: 'Declined' }),
        signatureHeader: validSig,
        timestampHeader: String(now),
        secret: WEBHOOK_SECRET,
        nowSeconds: now,
      });
      expect(tampered).toEqual({ valid: false, reason: 'invalid_signature' });

      // Stale timestamp (301s old)
      const stale = verifyDiditWebhookSignature({
        rawBody: JSON.stringify(payload),
        signatureHeader: validSig,
        timestampHeader: String(now - 301),
        secret: WEBHOOK_SECRET,
        nowSeconds: now,
      });
      expect(stale).toEqual({ valid: false, reason: 'timestamp_out_of_range' });

      // Future timestamp (301s ahead)
      const future = verifyDiditWebhookSignature({
        rawBody: JSON.stringify(payload),
        signatureHeader: validSig,
        timestampHeader: String(now + 301),
        secret: WEBHOOK_SECRET,
        nowSeconds: now,
      });
      expect(future).toEqual({ valid: false, reason: 'timestamp_out_of_range' });

      // Missing headers
      expect(
        verifyDiditWebhookSignature({
          rawBody: JSON.stringify(payload),
          signatureHeader: null,
          timestampHeader: String(now),
          secret: WEBHOOK_SECRET,
          nowSeconds: now,
        }),
      ).toEqual({ valid: false, reason: 'missing_signature_headers' });

      expect(
        verifyDiditWebhookSignature({
          rawBody: JSON.stringify(payload),
          signatureHeader: validSig,
          timestampHeader: undefined,
          secret: WEBHOOK_SECRET,
          nowSeconds: now,
        }),
      ).toEqual({ valid: false, reason: 'missing_signature_headers' });
    });

    it('supports key rotation via X-Signature-V2-Previous', () => {
      const now = 1_750_000_000;
      const oldSecret = 'old-didit-webhook-secret-11111';
      const payload = { session_id: 'sess-rotate-1', status: 'Approved' };
      const prevSig = signDiditPayload(payload, oldSecret);

      const res = verifyDiditWebhookSignature({
        rawBody: JSON.stringify(payload),
        signatureHeader: '0'.repeat(64),
        previousSignatureHeader: prevSig,
        timestampHeader: String(now),
        secret: WEBHOOK_SECRET,
        previousSecret: oldSecret,
        nowSeconds: now,
      });
      expect(res.valid).toBe(true);
    });
  });

  describe('parseDiditDecision()', () => {
    it('extracts claims for Approved Thai ID adult (age 20 and older) and minimizes without raw PII', () => {
      const parsed = parseDiditDecision({
        session_id: 'sess-adult-1',
        vendor_data: USER_A,
        status: 'Approved',
        decision: {
          id_verification: {
            status: 'Approved',
            document_number: '1-1017-00203-45-0',
            date_of_birth: '2000-05-15',
          },
          liveness: { status: 'Approved' },
          face_match: { status: 'Approved' },
        },
      });

      expect(parsed.outcome).toBe('verified');
      expect(parsed.rejectionReason).toBeNull();
      expect(parsed.claims).toEqual({
        provider: 'didit',
        providerSubject: 'sess-adult-1',
        nationalId: VALID_THAI_ID,
        birthdate: '2000-05-15',
      });

      const minimized = minimizeVerifiedIdentityClaims(
        parsed.claims!,
        PEPPER,
        new Date('2026-12-30T00:00:00Z'),
      );
      expect(minimized.isAge20Plus).toBe(true);
      expect(minimized.birthYear).toBe(2000);
      expect(JSON.stringify(minimized)).not.toContain(VALID_THAI_ID);
      expect(JSON.stringify(minimized)).not.toContain('2000-05-15');
    });

    it('supports v3 array fields (id_verifications[]) and rejects age 19 during minimization', () => {
      const parsed = parseDiditDecision({
        session_id: 'sess-age19-1',
        vendor_data: USER_A,
        status: 'Approved',
        id_verifications: [
          {
            status: 'Approved',
            personal_number: VALID_THAI_ID,
            date_of_birth: '2007-06-01',
          },
        ],
      });

      expect(parsed.outcome).toBe('verified');
      expect(parsed.claims?.birthdate).toBe('2007-06-01');

      const minimized = minimizeVerifiedIdentityClaims(
        parsed.claims!,
        PEPPER,
        new Date('2026-12-30T00:00:00Z'),
      );
      expect(minimized.isAge20Plus).toBe(false);
      expect(minimized.birthYear).toBe(2007);
    });

    it('maps Declined (including liveness/face_match/document), In Review, and Expired accurately', () => {
      expect(
        parseDiditDecision({
          session_id: 'sess-declined',
          vendor_data: USER_A,
          status: 'Declined',
          decision: { liveness: { status: 'Declined' } },
        }),
      ).toMatchObject({
        outcome: 'rejected',
        rejectionReason: 'liveness_failed',
        claims: null,
      });

      expect(
        parseDiditDecision({
          session_id: 'sess-face',
          vendor_data: USER_A,
          status: 'Declined',
          decision: { face_match: { status: 'Declined' } },
        }),
      ).toMatchObject({
        outcome: 'rejected',
        rejectionReason: 'face_mismatch',
        claims: null,
      });

      expect(
        parseDiditDecision({
          session_id: 'sess-review',
          vendor_data: USER_A,
          status: 'In Review',
        }),
      ).toMatchObject({
        outcome: 'manual_review',
        rejectionReason: null,
        claims: null,
      });

      expect(
        parseDiditDecision({
          session_id: 'sess-expired',
          vendor_data: USER_A,
          status: 'Expired',
        }),
      ).toMatchObject({
        outcome: 'expired',
        rejectionReason: 'session_expired',
        claims: null,
      });
    });
  });

  describe('POST /api/v1/identity/webhooks/didit', () => {
    it('returns 503 when Didit verification is disabled', async () => {
      vi.stubEnv('IDENTITY_VERIFICATION_MODE', 'disabled');
      const res = await diditWebhookPost(
        new Request('http://localhost:3000/api/v1/identity/webhooks/didit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }),
      );
      expect(res.status).toBe(503);
      expect(res.headers.get('Cache-Control')).toBe('private, no-store');
      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.error.details.reason).toBe('identity_verification_disabled');
    });

    it('returns 401 when webhook signature is invalid or timestamp is stale', async () => {
      for (const [k, v] of Object.entries(FULL_DIDIT_ENV)) {
        vi.stubEnv(k, v);
      }
      const { admin } = createInMemorySupabaseAdmin();
      getAdminMock.mockReturnValue(admin);

      const payload = { session_id: 'sess-bad-sig', vendor_data: USER_A, status: 'Approved' };
      const nowSec = Math.floor(Date.now() / 1000);

      const badSigRes = await diditWebhookPost(
        new Request('http://localhost:3000/api/v1/identity/webhooks/didit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-signature-v2': 'deadbeef'.repeat(8),
            'x-timestamp': String(nowSec),
          },
          body: JSON.stringify(payload),
        }),
      );
      expect(badSigRes.status).toBe(401);

      const staleRes = await diditWebhookPost(
        new Request('http://localhost:3000/api/v1/identity/webhooks/didit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-signature-v2': signDiditPayload(payload),
            'x-timestamp': String(nowSec - 600),
          },
          body: JSON.stringify(payload),
        }),
      );
      expect(staleRes.status).toBe(401);
    });

    it('returns 200 on verified adult, underage rejection, and cross-account duplicate without storing raw PII', async () => {
      for (const [k, v] of Object.entries(FULL_DIDIT_ENV)) {
        vi.stubEnv(k, v);
      }
      const { admin, vault, verifications, auditLogs } = createInMemorySupabaseAdmin();
      getAdminMock.mockReturnValue(admin);

      const nowSec = Math.floor(Date.now() / 1000);

      // 1. Lightweight Approved webhook triggers authoritative server-to-server Didit decision fetch
      const lightweightPayload = {
        session_id: 'sess-live-adult',
        vendor_data: USER_A,
        status: 'Approved',
      };
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            session_id: 'sess-live-adult',
            vendor_data: USER_A,
            status: 'Approved',
            decision: {
              id_verification: {
                status: 'Approved',
                document_number: VALID_THAI_ID,
                date_of_birth: '1999-03-20',
              },
              liveness: { status: 'Approved' },
              face_match: { status: 'Approved' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      vi.stubGlobal('fetch', fetchMock);

      const verifiedRes = await diditWebhookPost(
        new Request('http://localhost:3000/api/v1/identity/webhooks/didit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-signature-v2': signDiditPayload(lightweightPayload),
            'x-timestamp': String(nowSec),
          },
          body: JSON.stringify(lightweightPayload),
        }),
      );

      expect(verifiedRes.status).toBe(200);
      const verifiedJson = await verifiedRes.json();
      expect(verifiedJson).toEqual({
        ok: true,
        data: {
          received: true,
          processed: true,
          status: 'verified',
          rejectionReason: null,
        },
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(vault.get(USER_A)?.legal_verification_status).toBe('verified');

      // 2. Second account with the exact same Thai ID -> rejected with duplicate_identity_detected
      const dupPayload = {
        session_id: 'sess-live-dup',
        vendor_data: USER_B,
        status: 'Approved',
        decision: {
          id_verification: {
            status: 'Approved',
            document_number: VALID_THAI_ID,
            date_of_birth: '1999-03-20',
          },
        },
      };
      const dupRes = await diditWebhookPost(
        new Request('http://localhost:3000/api/v1/identity/webhooks/didit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-signature-v2': signDiditPayload(dupPayload),
            'x-timestamp': String(nowSec),
          },
          body: JSON.stringify(dupPayload),
        }),
      );
      expect(dupRes.status).toBe(200);
      expect(await dupRes.json()).toEqual({
        ok: true,
        data: {
          received: true,
          processed: true,
          status: 'rejected',
          rejectionReason: 'duplicate_identity_detected',
        },
      });

      // 3. Underage user (age 19) -> rejected with age_below_minimum
      const userUnderage = '33333333-3333-4333-8333-333333333333';
      const currentYear = new Date().getUTCFullYear();
      const underageDob = `${currentYear - 19}-06-15`;
      const underagePayload = {
        session_id: 'sess-live-underage',
        vendor_data: userUnderage,
        status: 'Approved',
        decision: {
          id_verification: {
            status: 'Approved',
            document_number: '1234567890121',
            date_of_birth: underageDob,
          },
        },
      };
      const underageRes = await diditWebhookPost(
        new Request('http://localhost:3000/api/v1/identity/webhooks/didit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-signature-v2': signDiditPayload(underagePayload),
            'x-timestamp': String(nowSec),
          },
          body: JSON.stringify(underagePayload),
        }),
      );
      expect(underageRes.status).toBe(200);
      expect(await underageRes.json()).toEqual({
        ok: true,
        data: {
          received: true,
          processed: true,
          status: 'rejected',
          rejectionReason: 'age_below_minimum',
        },
      });

      // Verify zero raw PII leaked into vault, public verifications, or audit logs
      const allPersisted = JSON.stringify({
        vault: Array.from(vault.values()),
        verifications,
        auditLogs,
      });
      expect(allPersisted).not.toContain(VALID_THAI_ID);
      expect(allPersisted).not.toContain('1234567890121');
      expect(allPersisted).not.toContain('1999-03-20');
      expect(allPersisted).not.toContain(underageDob);
    });
  });
});
