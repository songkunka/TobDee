import { vi } from 'vitest';

export const trialEnv = {
  APP_ENV: 'development', NEXT_PUBLIC_APP_ENV: 'development',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'public-test-only', SUPABASE_SERVICE_ROLE_KEY: 'server-test-only',
  ALLOW_SANDBOX_WRITES: 'true', IDENTITY_PROVIDER_MODE: 'mock', AI_PROVIDER_MODE: 'mock',
  PAYMENT_PROVIDER_MODE: 'sandbox', NOTIFICATION_PROVIDER_MODE: 'mock',
};

export function useTrialEnv() {
  for (const [key,value] of Object.entries(trialEnv)) vi.stubEnv(key,value);
  vi.stubEnv('CONTEXT',undefined);
  vi.stubEnv('BRANCH',undefined);
}
