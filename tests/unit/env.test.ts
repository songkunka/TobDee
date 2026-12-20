import { trialEnv } from './trial-env';
import { describe, expect, it } from 'vitest';
import { getProviderEnv, getServerEnv, isSupabaseConfigured } from '@/lib/env';

describe('Environment Validation & Production Guard', () => {
  const validBaseEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'test',
    APP_ENV: 'local',
    NEXT_PUBLIC_SUPABASE_URL: 'https://abcxyz.supabase.co',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-123',
    IDENTITY_PROVIDER_MODE: 'not_configured',
    PAYMENT_PROVIDER_MODE: 'not_configured',
    AI_PROVIDER_MODE: 'not_configured',
  };

  it('parses valid local env configuration', () => {
    const parsed = getServerEnv(validBaseEnv);
    expect(parsed.APP_ENV).toBe('development');
    expect(parsed.IDENTITY_PROVIDER_MODE).toBe('not_configured');
  });

  it('blocks sandbox identity provider in production', () => {
    expect(() =>
      getServerEnv({
        ...validBaseEnv,
        APP_ENV: 'production',
        IDENTITY_PROVIDER_MODE: 'sandbox',
      })
    ).toThrow(/SECURITY GUARD/);
  });

  it('blocks sandbox payment provider in production', () => {
    expect(() =>
      getServerEnv({
        ...validBaseEnv,
        APP_ENV: 'production',
        PAYMENT_PROVIDER_MODE: 'sandbox',
      })
    ).toThrow(/SECURITY GUARD/);
  });

  it('allows sandbox provider in sandbox environment', () => {
    const parsed = getProviderEnv({
      NODE_ENV: 'test',
      ...trialEnv,
      APP_ENV: 'sandbox',
      IDENTITY_PROVIDER_MODE: 'mock',
      PAYMENT_PROVIDER_MODE: 'sandbox',
    });
    expect(parsed.APP_ENV).toBe('development');
    expect(parsed.IDENTITY_PROVIDER_MODE).toBe('mock');
  });

  it('detects placeholder or missing supabase config truthfully', () => {
    expect(isSupabaseConfigured({ NODE_ENV: 'test' })).toBe(false);
    expect(
      isSupabaseConfigured({
        NODE_ENV: 'test',
        NEXT_PUBLIC_SUPABASE_URL: 'https://your-project-ref.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'your-supabase-anon-key',
      })
    ).toBe(false);
    expect(isSupabaseConfigured(validBaseEnv)).toBe(true);
  });
});
