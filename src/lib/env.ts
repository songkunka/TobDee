import { z } from 'zod';

export type AppEnv = 'local' | 'sandbox' | 'production';
export type IdentityProviderMode = 'not_configured' | 'sandbox' | 'thaid';
export type PaymentProviderMode = 'not_configured' | 'sandbox' | 'live';
export type AiProviderMode = 'not_configured' | 'sandbox' | 'live';

const providerSchema = z.object({
  APP_ENV: z.enum(['local', 'sandbox', 'production']).default('local'),
  NEXT_PUBLIC_APP_ENV: z.enum(['local', 'sandbox', 'production']).optional(),
  NEXT_PUBLIC_SITE_URL: z.string().url().default('http://localhost:3000'),
  IDENTITY_PROVIDER_MODE: z.enum(['not_configured', 'sandbox', 'thaid']).default('not_configured'),
  PAYMENT_PROVIDER_MODE: z.enum(['not_configured', 'sandbox', 'live']).default('not_configured'),
  AI_PROVIDER_MODE: z.enum(['not_configured', 'sandbox', 'live']).default('not_configured'),
});

const serverEnvSchema = providerSchema.extend({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url('NEXT_PUBLIC_SUPABASE_URL must be a valid URL'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1, 'NEXT_PUBLIC_SUPABASE_ANON_KEY is required'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type ProviderEnv = z.infer<typeof providerSchema>;

function assertProductionGuards(parsed: ProviderEnv) {
  if (parsed.APP_ENV === 'production') {
    if (
      parsed.IDENTITY_PROVIDER_MODE === 'sandbox' ||
      parsed.PAYMENT_PROVIDER_MODE === 'sandbox' ||
      parsed.AI_PROVIDER_MODE === 'sandbox'
    ) {
      throw new Error('SECURITY GUARD: Sandbox provider mode is forbidden in production.');
    }
  }
}

export function getProviderEnv(envSource: NodeJS.ProcessEnv = process.env): ProviderEnv {
  const parsed = providerSchema.parse(envSource);
  assertProductionGuards(parsed);
  return parsed;
}

export function getServerEnv(envSource: NodeJS.ProcessEnv = process.env): ServerEnv {
  const parsed = serverEnvSchema.parse(envSource);
  assertProductionGuards(parsed);
  return parsed;
}

export function isSupabaseConfigured(envSource: NodeJS.ProcessEnv = process.env): boolean {
  const url = envSource.NEXT_PUBLIC_SUPABASE_URL;
  const key = envSource.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return false;
  if (url.includes('your-project-ref') || key.includes('your-supabase-anon-key')) {
    return false;
  }
  return z.string().url().safeParse(url).success;
}

export function getPublicAppEnv(): AppEnv {
  const raw = process.env.NEXT_PUBLIC_APP_ENV ?? process.env.APP_ENV;
  if (raw === 'sandbox' || raw === 'production') return raw;
  return 'local';
}
