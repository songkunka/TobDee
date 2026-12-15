import { describe, expect, it } from 'vitest';
import { decidePostAuthRoute } from '@/lib/routing';

describe('decidePostAuthRoute (Unified Account)', () => {
  it('routes any standard user directly to /dashboard', () => {
    expect(decidePostAuthRoute({ roles: [] })).toBe('/dashboard');
    expect(decidePostAuthRoute({ roles: ['user'] })).toBe('/dashboard');
  });

  it('routes back-office user to /admin by default', () => {
    expect(decidePostAuthRoute({ roles: ['admin'] })).toBe('/admin');
    expect(decidePostAuthRoute({ roles: ['reviewer'] })).toBe('/admin');
  });

  it('ignores auth-entry preferredNext paths such as /login or /choose-role', () => {
    expect(
      decidePostAuthRoute({
        roles: ['user'],
        preferredNext: '/login',
      }),
    ).toBe('/dashboard');

    expect(
      decidePostAuthRoute({
        roles: ['user'],
        preferredNext: '/choose-role',
      }),
    ).toBe('/dashboard');
  });

  it('respects authorized preferredNext deep links and blocks /admin for non-back-office users', () => {
    expect(
      decidePostAuthRoute({
        roles: ['user'],
        preferredNext: '/my-surveys/create',
      }),
    ).toBe('/my-surveys/create');

    expect(
      decidePostAuthRoute({
        roles: ['user'],
        preferredNext: '/admin',
      }),
    ).toBe('/dashboard');

    expect(
      decidePostAuthRoute({
        roles: ['admin'],
        preferredNext: '/admin',
      }),
    ).toBe('/admin');
  });
});
