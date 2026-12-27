import { useTrialEnv } from './trial-env';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/v1/identity/sessions/route';
import { getIdentityProviderStatus } from '@/features/identity/adapter';
import { identityNote } from '@/features/identity/status';
import { MockIdentityProvider } from '@/providers/identity/mock.provider';

const user = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/v1', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser: user } }),
}));

const callbackUrl = 'http://localhost:3000/kyc';
const start = (body: object) =>
  POST(
    new Request('http://localhost:3000/api/v1/identity/sessions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );

describe('identity verification gate', () => {
  beforeEach(() => {
    useTrialEnv();
    user.mockResolvedValue({ data: { user: { id: 'test' } } });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('closes POST /api/v1/identity/sessions with 503 when RP/eKYC is not authorized (no mock sessions)', async () => {
    expect(getIdentityProviderStatus().canStartMock).toBe(false);
    expect(getIdentityProviderStatus().canVerifyRealMoneyTasks).toBe(false);
    const response = await start({ callbackUrl });
    expect(response.status).toBe(503);
    const json = await response.json();
    expect(json.ok).toBe(false);
    expect(json.error.details.reason).toBe('identity_verification_disabled');
  });

  it('keeps isolated MockIdentityProvider fixture pending and unknown sessions expired', async () => {
    const provider = new MockIdentityProvider();
    const session = await provider.createSession({ userId: 'test', callbackUrl });
    expect(await provider.getVerificationStatus(session.sessionId)).toMatchObject({
      status: 'pending',
      isAgeVerifiedByKyc: false,
      isMock: true,
    });
    expect((await provider.getVerificationStatus('unknown')).status).toBe('expired');
  });

  it('does not enable incompatible registry modes or production without explicit RP approval', () => {
    vi.stubEnv('IDENTITY_PROVIDER_MODE', 'sandbox');
    expect(getIdentityProviderStatus().canStartMock).toBe(false);
    expect(getIdentityProviderStatus().canVerifyRealMoneyTasks).toBe(false);
    vi.stubEnv('IDENTITY_PROVIDER_MODE', 'mock');
    vi.stubEnv('APP_ENV', 'production');
    expect(getIdentityProviderStatus().canStartMock).toBe(false);
    expect(getIdentityProviderStatus().canVerifyRealMoneyTasks).toBe(false);
  });

  it('shows a next step for failures and never promotes stored status to proof', () => {
    expect(identityNote({ status: 'verified' })).toContain('ไม่ได้');
    expect(identityNote({ status: 'failed' })).toContain('ไม่สำเร็จ');
    expect(identityNote({ status: 'manual_review' })).toContain('รอผล');
    expect(identityNote({ status: 'verified', expires_at: '2020-01-01' })).toContain('หมดอายุ');
    expect(identityNote(null)).toContain('ยังไม่มี');
  });
});
