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
const start = (body: object) => POST(new Request('http://localhost:3000/api/v1/identity/sessions',
  { method: 'POST', body: JSON.stringify(body) }));

describe('identity sandbox', () => {
  beforeEach(() => {
    vi.stubEnv('APP_ENV', 'sandbox');
    vi.stubEnv('NEXT_PUBLIC_APP_ENV', 'sandbox');
    vi.stubEnv('IDENTITY_PROVIDER_MODE', 'mock');
    vi.stubEnv('PAYMENT_PROVIDER_MODE', 'sandbox');
    vi.stubEnv('AI_PROVIDER_MODE', 'mock');
    vi.stubEnv('NOTIFICATION_PROVIDER_MODE', 'mock');
    user.mockResolvedValue({ data: { user: { id: 'test' } } });
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  it('starts only a mock session without verifying age', async () => {
    expect(getIdentityProviderStatus().canStartMock).toBe(true);
    const response = await start({ callbackUrl });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      data: { isMock: true, isAgeVerifiedByKyc: false, ageVerificationSource: 'self_declared',
        sessionId: expect.stringMatching(/^mock-idv-/) }, meta: { isMock: true },
    });
  });

  it('rejects extra fields and unauthenticated starts', async () => {
    expect((await start({ callbackUrl, verified: true })).status).toBe(400);
    user.mockResolvedValue({ data: { user: null } });
    expect((await start({ callbackUrl })).status).toBe(401);
  });

  it('keeps sandbox sessions pending and unknown sessions expired', async () => {
    const provider = new MockIdentityProvider();
    const session = await provider.createSession({ userId: 'test', callbackUrl });
    expect(await provider.getVerificationStatus(session.sessionId)).toMatchObject({
      status: 'pending', isAgeVerifiedByKyc: false, isMock: true,
    });
    expect((await provider.getVerificationStatus('unknown')).status).toBe('expired');
  });

  it('does not enable incompatible registry modes or production', () => {
    vi.stubEnv('IDENTITY_PROVIDER_MODE', 'sandbox');
    expect(getIdentityProviderStatus().canStartMock).toBe(false);
    vi.stubEnv('IDENTITY_PROVIDER_MODE', 'mock');
    vi.stubEnv('APP_ENV', 'production');
    expect(getIdentityProviderStatus().canStartMock).toBe(false);
  });

  it('shows a next step for failures and never promotes stored status to proof', () => {
    expect(identityNote({ status: 'verified' })).toContain('ไม่ได้');
    expect(identityNote({ status: 'failed' })).toContain('ไม่สำเร็จ');
    expect(identityNote({ status: 'manual_review' })).toContain('รอผล');
    expect(identityNote({ status: 'verified', expires_at: '2020-01-01' })).toContain('หมดอายุ');
    expect(identityNote(null)).toContain('ยังไม่มี');
  });
});
