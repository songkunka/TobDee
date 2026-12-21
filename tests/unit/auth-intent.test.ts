import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loginAction, registerAction } from '@/features/auth/actions';
import { GET } from '@/app/auth/callback/route';
import { authCallbackUrl, onboardingTarget, sanitizeNextPath } from '@/lib/routing';

const user = { id: 'account', email: 'test@example.org' };
const auth = {
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  exchangeCodeForSession: vi.fn(),
};
const existing = vi.fn();
const insert = vi.fn();
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth,
    from: (table: string) => ({
      upsert: vi.fn(), insert,
      select: () => ({
        eq: () => table === 'user_roles' ? { data: [] } : { maybeSingle: existing },
      }),
    }),
  }),
}));
const policy = vi.hoisted(() => vi.fn());
vi.mock('@/lib/env', () => ({ isSupabaseConfigured: () => true, runtimePolicy: policy }));
vi.mock('@/lib/audit', () => ({ recordAuditEvent: vi.fn() }));
vi.mock('next/navigation', () => ({
  redirect: (path: string) => { throw new Error('redirect ' + path); },
}));

function form(next: string) {
  const data = new FormData();
  data.set('displayName', 'Test');
  data.set('email', user.email);
  data.set('password', 'test-only-1');
  data.set('acceptTerms', 'on');
  data.set('acknowledgePrivacy', 'on');
  data.set('next', next);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  policy.mockReturnValue({accountWrites:true});
  existing.mockResolvedValue({ data: user });
  auth.exchangeCodeForSession.mockResolvedValue({ data: { user } });
});

describe.each(['/my-surveys/create', '/surveys'])('intent %s', next => {
  it('returns an existing password user to the selected page', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { user } });
    await expect(loginAction(undefined, form(next))).rejects.toThrow('redirect ' + next);
    expect(insert).not.toHaveBeenCalled();
  });

  it('returns a new user with an immediate session', async () => {
    auth.signUp.mockResolvedValue({ data: { user, session: {} } });
    await expect(registerAction(undefined, form(next))).rejects.toThrow('redirect ' + next);
  });

  it('routes default registration straight into the interactive welcome onboarding flow', async () => {
    auth.signUp.mockResolvedValue({ data: { user, session: {} } });
    await expect(registerAction(undefined, form('/dashboard'))).rejects.toThrow(
      'redirect /onboarding?welcome=1',
    );
  });

  it('round trips the email confirmation link for a new user', async () => {
    auth.signUp.mockResolvedValue({ data: { user, session: null } });
    expect((await registerAction(undefined, form(next))).success).toBeTruthy();
    const url = new URL(auth.signUp.mock.calls[0][0].options.emailRedirectTo);
    expect(url.pathname).toBe('/auth/callback');
    url.searchParams.set('code', 'test');
    const response = await GET(new Request(url));
    expect(response.headers.get('location')).toBe(url.origin + next);
  });

  it.each([true, false])('returns Google users (existing=%s)', async known => {
    existing.mockResolvedValue({ data: known ? user : null });
    const url = new URL(authCallbackUrl('https://example.org', next));
    url.searchParams.set('code', 'test');
    const response = await GET(new Request(url));
    expect(response.headers.get('location')).toBe(url.origin + next);
    expect(insert).toHaveBeenCalledTimes(known ? 0 : 1);
  });

  it('keeps the destination on callback retry and profile save', async () => {
    const result = await GET(new Request(authCallbackUrl('https://example.org', next)));
    const retry = new URL(result.headers.get('location')!);
    expect(retry.pathname).toBe('/login');
    expect(retry.searchParams.get('next')).toBe(next);
    expect(onboardingTarget(next)).toBe(next);
    expect(sanitizeNextPath('/onboarding?next=' + encodeURIComponent(next))).toBe('/onboarding?next=' + next);
  });
});

it.each(['//example.org', '/%2fexample.org', '/\\example.org', '/login', '/auth/callback',
  '/my-surveys/../admin', '/api/me', '/register', '/choose-role'])('rejects unsafe next %s', path => {
  expect(sanitizeNextPath(path)).toBe('/dashboard');
  expect(onboardingTarget(path)).toBeNull();
});

it('preserves password login but skips registration and app provisioning on an untrusted target', async () => {
  policy.mockReturnValue({accountWrites:false});
  existing.mockResolvedValue({data:null});
  auth.signInWithPassword.mockResolvedValue({data:{user}});
  await expect(loginAction(undefined, form('/surveys'))).rejects.toThrow('redirect /surveys');
  expect((await registerAction(undefined, form('/surveys'))).error).toBeTruthy();
  expect(auth.signUp).not.toHaveBeenCalled();
  expect(insert).not.toHaveBeenCalled();
});

it.each(['acceptTerms', 'acknowledgePrivacy'])('rejects missing %s before sign-up', async field => {
  const data = form('/surveys');
  data.delete(field);
  expect((await registerAction(undefined, data)).error).toBeTruthy();
  expect(auth.signUp).not.toHaveBeenCalled();
});

it('does not infer consent or copy the email prefix on a Google callback', async () => {
  existing.mockResolvedValue({ data: null });
  const url = new URL(authCallbackUrl('https://example.org', '/surveys'));
  url.searchParams.set('code', 'test');
  await GET(new Request(url));
  expect(insert).toHaveBeenCalledWith({ id: user.id, display_name: 'ผู้ใช้งาน' });
});

it('does not invent consent on first password login', async () => {
  existing.mockResolvedValue({ data: null });
  auth.signInWithPassword.mockResolvedValue({ data: { user } });
  await expect(loginAction(undefined, form('/surveys'))).rejects.toThrow('redirect /surveys');
  expect(insert.mock.calls[0][0]).not.toHaveProperty('accepted_terms_at');
  expect(insert.mock.calls[0][0]).not.toHaveProperty('acknowledged_privacy_at');
});
