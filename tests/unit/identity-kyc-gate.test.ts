import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTrialEnv } from './trial-env';

(globalThis as { React?: typeof React }).React = React;

const { getUserMock, getAdminMock, rpcMock, profileLookupMock } = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  getAdminMock: vi.fn(),
  rpcMock: vi.fn(),
  profileLookupMock: vi.fn(),
}));

vi.mock('@/lib/supabase/v1', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser: getUserMock } }),
  createSupabaseAdminClient: () => getAdminMock(),
}));

import { IdentityVerificationCard } from '@/app/(app)/kyc/IdentityVerificationCard';
import { GET as identityStatusGet } from '@/app/api/v1/identity/status/route';
import { POST as surveyStartPost } from '@/app/api/v1/surveys/[id]/start/route';
import {
  evaluateSurveyKycGate,
  isSurveyKycGateEnforced,
} from '@/modules/identity/gate';
import { evaluateIdentityVerificationReadiness } from '@/modules/identity/readiness';
import {
  finalizeIdentityVerification,
  getUserIdentitySummary,
  syncDiditVerificationSession,
  type SupabaseAdminLike,
  type UserIdentitySummary,
} from '@/modules/identity/service';

const PEPPER = 'kyc-gate-test-pepper-secret-67890';
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const SURVEY_ID = 'ec93fcaf-8fc1-427c-b237-b6c02db1a08a';
const VERSION_ID = 'c5560403-a9a7-4409-b6c2-f59cb0933ac4';
const VALID_THAI_ID = '3100601234565';

const FULL_DIDIT_ENV = {
  IDENTITY_VERIFICATION_MODE: 'didit',
  DIDIT_API_KEY: 'didit-key-gate',
  DIDIT_WORKFLOW_ID: 'wf-gate-v3',
  DIDIT_WEBHOOK_SECRET: 'didit-webhook-gate-secret-12345',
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

function createInMemorySupabaseAdmin(options?: {
  initialVault?: VaultRow[];
  initialVerifications?: VerificationRow[];
}) {
  const vault = new Map<string, VaultRow>(
    (options?.initialVault ?? []).map((row) => [row.user_id, { ...row }]),
  );
  const verifications: VerificationRow[] = [...(options?.initialVerifications ?? [])];
  const auditLogs: Record<string, unknown>[] = [];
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

  const admin = {
    rpc: rpcMock,
    schema: (name: string) => {
      if (name !== 'identity_vault') {
        throw new Error(`Unexpected schema: ${name}`);
      }
      return { from: () => vaultTable };
    },
    from: (table: string) => {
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
                return { data: matches[matches.length - 1] ?? null, error: null };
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
          select: () => ({
            eq: () => ({
              maybeSingle: profileLookupMock,
            }),
          }),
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

function makeSummary(
  status: UserIdentitySummary['status'],
  isVerifiedByLiveProvider: boolean,
): UserIdentitySummary {
  return {
    status,
    isVerifiedByLiveProvider,
    provider: isVerifiedByLiveProvider ? 'didit' : null,
    verifiedAt: isVerifiedByLiveProvider ? '2026-12-30T00:00:00Z' : null,
    expiresAt: isVerifiedByLiveProvider ? '2028-12-30T00:00:00Z' : null,
    rejectionReason: status === 'rejected' ? 'provider_declined' : null,
    pendingSessionId: status === 'pending' ? 'sess-pending-1' : null,
  };
}

describe('Strict Survey KYC Gate, Cross-Account Duplicate Detection & KYC UI Copy Guard', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getUserMock.mockResolvedValue({ data: { user: { id: USER_A } }, error: null });
    profileLookupMock.mockResolvedValue({
      data: { birth_year: 1995, age_confirmed_18_plus: true },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe('evaluateSurveyKycGate()', () => {
    it('does not block local unconfigured mode when REQUIRE_KYC_FOR_SURVEYS is unset', async () => {
      const env = { IDENTITY_VERIFICATION_MODE: 'disabled' };
      expect(isSurveyKycGateEnforced(env)).toBe(false);

      const gate = await evaluateSurveyKycGate({
        userId: USER_A,
        summary: makeSummary('unverified', false),
        env,
      });
      expect(gate).toEqual({
        allowed: true,
        enforced: false,
        reason: null,
        kycStatus: 'unverified',
        isVerifiedByLiveProvider: false,
        redirectTo: '/kyc',
      });
    });

    it('enforces strict KYC when REQUIRE_KYC_FOR_SURVEYS=true and blocks non-live-verified states', async () => {
      const env = {
        IDENTITY_VERIFICATION_MODE: 'disabled',
        REQUIRE_KYC_FOR_SURVEYS: 'true',
      };
      expect(isSurveyKycGateEnforced(env)).toBe(true);

      const blockedStates: Array<[UserIdentitySummary['status'], boolean]> = [
        ['unverified', false],
        ['pending', false],
        ['manual_review', false],
        ['rejected', false],
        ['expired', false],
        // Legacy non-live verified row must never pass strict KYC gate
        ['verified', false],
      ];

      for (const [status, live] of blockedStates) {
        const res = await evaluateSurveyKycGate({
          userId: USER_A,
          summary: makeSummary(status, live),
          env,
        });
        expect(res).toEqual({
          allowed: false,
          enforced: true,
          reason: 'kyc_verification_required',
          kycStatus: status,
          isVerifiedByLiveProvider: false,
          redirectTo: '/kyc',
        });
      }

      const allowed = await evaluateSurveyKycGate({
        userId: USER_A,
        summary: makeSummary('verified', true),
        env,
      });
      expect(allowed).toEqual({
        allowed: true,
        enforced: true,
        reason: null,
        kycStatus: 'verified',
        isVerifiedByLiveProvider: true,
        redirectTo: '/kyc',
      });
    });

    it('automatically enforces strict KYC whenever a live provider readiness is enabled', async () => {
      expect(isSurveyKycGateEnforced(FULL_DIDIT_ENV)).toBe(true);

      const blocked = await evaluateSurveyKycGate({
        userId: USER_A,
        summary: makeSummary('pending', false),
        env: FULL_DIDIT_ENV,
      });
      expect(blocked.allowed).toBe(false);
      expect(blocked.enforced).toBe(true);
      expect(blocked.reason).toBe('kyc_verification_required');

      const passed = await evaluateSurveyKycGate({
        userId: USER_A,
        summary: makeSummary('verified', true),
        env: FULL_DIDIT_ENV,
      });
      expect(passed.allowed).toBe(true);
      expect(passed.enforced).toBe(true);
      expect(passed.reason).toBeNull();
    });

    it('blocks POST /api/v1/surveys/[id]/start with 403 when strict KYC is required and unverified, then allows after live verification', async () => {
      useTrialEnv();
      vi.stubEnv('REQUIRE_KYC_FOR_SURVEYS', 'true');

      const { admin, vault, verifications } = createInMemorySupabaseAdmin();
      getAdminMock.mockReturnValue(admin);

      const startBody = {
        action: 'start',
        version: VERSION_ID,
        accepted: true,
        consentVersion: 'v1',
      };

      const blockedRes = await surveyStartPost(
        new Request('http://localhost/api/v1/surveys/test/start', {
          method: 'POST',
          body: JSON.stringify(startBody),
        }),
        { params: Promise.resolve({ id: SURVEY_ID }) },
      );

      expect(blockedRes.status).toBe(403);
      expect(blockedRes.headers.get('Cache-Control')).toBe('private, no-store');
      const blockedJson = await blockedRes.json();
      expect(blockedJson.ok).toBe(false);
      expect(blockedJson.error.code).toBe('ERR_FORBIDDEN');
      expect(blockedJson.error.details).toEqual({
        reason: 'kyc_verification_required',
        kycStatus: 'unverified',
        redirectTo: '/kyc',
      });
      expect(rpcMock).not.toHaveBeenCalled();

      // Mark USER_A live-verified in vault + public table
      vault.set(USER_A, {
        user_id: USER_A,
        legal_verification_status: 'verified',
        provider: 'didit',
        is_mock: false,
        updated_at: '2026-12-30T00:00:00Z',
      });
      verifications.push({
        id: 'ver-live-1',
        user_id: USER_A,
        provider: 'didit',
        provider_ref: 'hash-ref-1',
        environment: 'local',
        status: 'verified',
        verified_at: '2026-12-30T00:00:00Z',
        expires_at: '2028-12-30T00:00:00Z',
        created_at: '2026-12-30T00:00:00Z',
      });
      rpcMock.mockResolvedValueOnce({ data: { state: 'draft' }, error: null });

      const allowedRes = await surveyStartPost(
        new Request('http://localhost/api/v1/surveys/test/start', {
          method: 'POST',
          body: JSON.stringify(startBody),
        }),
        { params: Promise.resolve({ id: SURVEY_ID }) },
      );
      expect(allowedRes.status).toBe(200);
      expect((await allowedRes.json()).data).toEqual({ state: 'draft' });
      expect(rpcMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('finalizeIdentityVerification() — Cross-Account Duplicate Detection & Idempotency', () => {
    it('verifies first account and rejects second account sharing the same Thai national ID', async () => {
      const { admin, vault, verifications, auditLogs } = createInMemorySupabaseAdmin();
      const now = new Date('2026-12-30T00:00:00Z');

      const first = await finalizeIdentityVerification({
        userId: USER_A,
        provider: 'didit',
        sessionId: 'sess-user-a',
        outcome: 'verified',
        claims: {
          provider: 'didit',
          providerSubject: 'sess-user-a',
          nationalId: VALID_THAI_ID,
          birthdate: '1998-04-10',
        },
        pepper: PEPPER,
        adminClient: admin,
        now,
      });

      expect(first.status).toBe('verified');
      expect(first.isVerifiedByLiveProvider).toBe(true);
      expect(first.rejectionReason).toBeNull();
      expect(vault.get(USER_A)?.legal_verification_status).toBe('verified');
      expect(vault.get(USER_A)?.duplicate_signal_hash).toMatch(/^[a-f0-9]{64}$/);

      // Second account submits the same Thai ID with hyphens
      const second = await finalizeIdentityVerification({
        userId: USER_B,
        provider: 'iapp',
        sessionId: 'sess-user-b',
        outcome: 'verified',
        claims: {
          provider: 'iapp',
          providerSubject: 'sess-user-b',
          nationalId: '3-1006-01234-56-5',
          birthdate: '1998-04-10',
        },
        pepper: PEPPER,
        adminClient: admin,
        now,
      });

      expect(second).toMatchObject({
        status: 'rejected',
        isVerifiedByLiveProvider: false,
        provider: 'iapp',
        rejectionReason: 'duplicate_identity_detected',
      });
      expect(vault.get(USER_B)?.legal_verification_status).toBe('rejected');
      expect(vault.get(USER_B)?.duplicate_signal_hash).toBeNull();

      // Summary for USER_B surfaces rejectionReason cleanly
      const summaryB = await getUserIdentitySummary(USER_B, { adminClient: admin, now });
      expect(summaryB.status).toBe('rejected');
      expect(summaryB.isVerifiedByLiveProvider).toBe(false);
      expect(summaryB.rejectionReason).toBe('duplicate_identity_detected');

      // Audit log captured duplicate event with zero raw PII
      expect(auditLogs.some((log) => log.action === 'identity.duplicate_detected')).toBe(
        true,
      );
      const serialized = JSON.stringify({
        vault: Array.from(vault.values()),
        verifications,
        auditLogs,
      });
      expect(serialized).not.toContain(VALID_THAI_ID);
      expect(serialized).not.toContain('1998-04-10');

      // Idempotency: re-running a failed webhook for already-verified USER_A never downgrades USER_A
      const replay = await finalizeIdentityVerification({
        userId: USER_A,
        provider: 'didit',
        outcome: 'rejected',
        rejectionReason: 'provider_declined',
        pepper: PEPPER,
        adminClient: admin,
        now,
      });
      expect(replay.status).toBe('verified');
      expect(replay.isVerifiedByLiveProvider).toBe(true);
      expect(replay.alreadyVerified).toBe(true);
    });

    it('syncs a pending Didit session via GET /api/v1/identity/status?sync=1', async () => {
      for (const [k, v] of Object.entries(FULL_DIDIT_ENV)) {
        vi.stubEnv(k, v);
      }

      const { admin } = createInMemorySupabaseAdmin({
        initialVault: [
          {
            user_id: USER_A,
            legal_verification_status: 'pending',
            provider: 'didit',
            is_mock: false,
            updated_at: '2026-12-30T00:00:00Z',
          },
        ],
        initialVerifications: [
          {
            id: 'ver-pending-1',
            user_id: USER_A,
            provider: 'didit',
            provider_ref: 'didit-sync-sess-1',
            environment: 'local',
            status: 'pending',
            verified_at: null,
            expires_at: null,
            created_at: '2026-12-30T00:00:00Z',
          },
        ],
      });
      getAdminMock.mockReturnValue(admin);

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            session_id: 'didit-sync-sess-1',
            vendor_data: USER_A,
            status: 'Approved',
            decision: {
              id_verification: {
                status: 'Approved',
                document_number: VALID_THAI_ID,
                date_of_birth: '2000-01-15',
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      vi.stubGlobal('fetch', fetchMock);

      const directSync = await syncDiditVerificationSession(USER_A, {
        adminClient: admin,
        env: FULL_DIDIT_ENV,
        fetchImpl: fetchMock as unknown as typeof fetch,
        now: new Date('2026-12-30T00:00:00Z'),
      });
      expect(directSync.status).toBe('verified');
      expect(directSync.isVerifiedByLiveProvider).toBe(true);
      expect(directSync.pendingSessionId).toBeNull();

      const statusRes = await identityStatusGet(
        new Request('http://localhost:3000/api/v1/identity/status?sync=1'),
      );
      expect(statusRes.status).toBe(200);
      expect(statusRes.headers.get('Cache-Control')).toBe('private, no-store');
      const statusJson = await statusRes.json();
      expect(statusJson.ok).toBe(true);
      expect(statusJson.data.status).toBe('verified');
      expect(statusJson.data.isVerifiedByLiveProvider).toBe(true);
    });
  });

  describe('KYC UI forbidden copy and age phrasing audit (src/app/(app)/kyc/*)', () => {
    it('contains zero forbidden UI words and zero disallowed age shorthand across all files in src/app/(app)/kyc/', () => {
      const kycDir = path.resolve(process.cwd(), 'src/app/(app)/kyc');
      const entries = fs
        .readdirSync(kycDir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.(tsx?|css)$/.test(entry.name));

      expect(entries.length).toBeGreaterThanOrEqual(3);

      const disallowedAgeShorthand = `20${'+'}`;
      const forbiddenThaiPhrases = [
        'ทดลอง',
        'ช่วงทดลอง',
        'โหมดทดลอง',
        'ฉบับทดลอง',
        'ยอดทดลอง',
        'จำลอง',
        'สมมติ',
        'ไม่มีการจ่ายเงินจริง',
        'ยังไม่เปิดให้บริการ',
      ];
      const forbiddenEnglishWordPatterns = [
        /\bSandbox\b/i,
        /\bMock\b/i,
        /\bMockup\b/i,
        /\bUNCONFIGURED\b/i,
      ];

      for (const entry of entries) {
        const fullPath = path.join(kycDir, entry.name);
        const content = fs.readFileSync(fullPath, 'utf8');

        expect(content, `${entry.name} must not contain disallowed age shorthand`).not.toContain(
          disallowedAgeShorthand,
        );

        for (const phrase of forbiddenThaiPhrases) {
          expect(content, `${entry.name} must not contain "${phrase}"`).not.toContain(phrase);
        }

        for (const pattern of forbiddenEnglishWordPatterns) {
          expect(content, `${entry.name} must not match ${pattern}`).not.toMatch(pattern);
        }
      }
    });

    it('renders IdentityVerificationCard cleanly across verified, pending, duplicate-rejected, didit, and iapp states', () => {
      const diditReadiness = evaluateIdentityVerificationReadiness(FULL_DIDIT_ENV);
      const iappReadiness = evaluateIdentityVerificationReadiness({
        IDENTITY_VERIFICATION_MODE: 'iapp',
        IAPP_API_KEY: 'iapp-ui-key',
        IDENTITY_HASH_PEPPER: PEPPER,
      });

      const verifiedHtml = renderToStaticMarkup(
        React.createElement(IdentityVerificationCard, {
          readiness: diditReadiness,
          initialSummary: makeSummary('verified', true),
        }),
      );
      expect(verifiedHtml).toContain('ยืนยันตัวตนเรียบร้อยแล้ว');
      expect(verifiedHtml).toContain('Didit eKYC');
      expect(verifiedHtml).not.toContain('เริ่มยืนยันตัวตนด้วยบัตรประชาชน');

      const pendingHtml = renderToStaticMarkup(
        React.createElement(IdentityVerificationCard, {
          readiness: diditReadiness,
          initialSummary: makeSummary('pending', false),
        }),
      );
      expect(pendingHtml).toContain('กำลังตรวจสอบผลการยืนยันตัวตน');
      expect(pendingHtml).toContain('ตรวจสอบสถานะอีกครั้ง');

      const dupRejectedHtml = renderToStaticMarkup(
        React.createElement(IdentityVerificationCard, {
          readiness: diditReadiness,
          initialSummary: {
            ...makeSummary('rejected', false),
            rejectionReason: 'duplicate_identity_detected',
          },
        }),
      );
      expect(dupRejectedHtml).toContain('ข้อมูลตัวตนนี้ถูกใช้ยืนยันกับบัญชีอื่นแล้ว');
      expect(dupRejectedHtml).not.toContain('ลองยืนยันตัวตนใหม่อีกครั้ง');

      const diditLaunchHtml = renderToStaticMarkup(
        React.createElement(IdentityVerificationCard, {
          readiness: diditReadiness,
          initialSummary: makeSummary('unverified', false),
        }),
      );
      expect(diditLaunchHtml).toContain('เริ่มยืนยันตัวตนด้วยบัตรประชาชน');
      expect(diditLaunchHtml).toContain('Didit eKYC');

      const iappWizardHtml = renderToStaticMarkup(
        React.createElement(IdentityVerificationCard, {
          readiness: iappReadiness,
          initialSummary: makeSummary('unverified', false),
        }),
      );
      expect(iappWizardHtml).toContain('image/jpeg,image/png,image/webp');
      expect(iappWizardHtml).toContain('capture="environment"');

      const disallowedAgeShorthand = `20${'+'}`;
      for (const html of [
        verifiedHtml,
        pendingHtml,
        dupRejectedHtml,
        diditLaunchHtml,
        iappWizardHtml,
      ]) {
        expect(html).not.toContain(disallowedAgeShorthand);
        expect(html).not.toMatch(/\b(Sandbox|Mock|Mockup|UNCONFIGURED)\b/i);
        expect(html).not.toContain('ทดลอง');
        expect(html).not.toContain('จำลอง');
        expect(html).not.toContain('ยังไม่เปิดให้บริการ');
      }
    });
  });
});
