import { z } from 'zod';

export type AppEnv = 'development' | 'staging' | 'production' | 'unconfigured';
type Source = Readonly<Record<string, string | undefined>>;

// Old local/sandbox installations are development only. Neither alias authorizes a hosted database.
function environment(raw?: string): AppEnv {
  const value = raw?.trim();
  if (value === 'local' || value === 'sandbox' || value === 'development') return 'development';
  return value === 'staging' || value === 'production' ? value : 'unconfigured';
}

function cleanEnv(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

export function getPublicAppEnv(): AppEnv {
  const rawServer = cleanEnv(process.env.APP_ENV);
  const server =
    !rawServer && process.env.CONTEXT === 'production'
      ? 'production'
      : environment(rawServer);
  const rawClient = cleanEnv(process.env.NEXT_PUBLIC_APP_ENV);
  const client =
    !rawClient && server === 'production'
      ? 'production'
      : environment(rawClient);
  return client === server ? client : 'unconfigured';
}

// Next embeds these public values at build time. Use the same values for guards and clients.
function publicConfig(source: Source) {
  return source === process.env ? {
    url: cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL) ?? cleanEnv(source.NEXT_PUBLIC_SUPABASE_URL),
    anonKey: cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ?? cleanEnv(source.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    app: cleanEnv(process.env.NEXT_PUBLIC_APP_ENV) ?? cleanEnv(source.NEXT_PUBLIC_APP_ENV),
  } : {
    url: cleanEnv(source.NEXT_PUBLIC_SUPABASE_URL),
    anonKey: cleanEnv(source.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    app: cleanEnv(source.NEXT_PUBLIC_APP_ENV),
  };
}

export function getSupabasePublicEnv(source: Source = process.env) {
  const { url, anonKey } = publicConfig(source);
  if (!url || !anonKey || url.includes('your-project-ref') || anonKey.includes('your-supabase-anon-key')) return null;
  try {
    const endpoint = new URL(url);
    if (!['https:', 'http:'].includes(endpoint.protocol) || endpoint.username || endpoint.password ||
        endpoint.search || endpoint.hash) return null;
    return { url, anonKey };
  } catch { return null; }
}

export function isSupabaseConfigured(source: Source = process.env) {
  return !!getSupabasePublicEnv(source);
}

const contexts: Record<AppEnv, string> = {
  development: 'dev',
  staging: 'branch-deploy',
  production: 'production',
  unconfigured: '',
};

const off = 'not_configured';
const disabled = { identity: off, payment: off, ai: off, notification: off } as const;
const trial = { identity: 'mock', payment: 'sandbox', ai: 'mock', notification: 'mock' } as const;
const modes = z.object({
  IDENTITY_PROVIDER_MODE: z.enum(['mock', off]).default(off),
  PAYMENT_PROVIDER_MODE: z.enum(['sandbox', off]).default(off),
  AI_PROVIDER_MODE: z.enum(['mock', off]).default(off),
  NOTIFICATION_PROVIDER_MODE: z.enum(['mock', off]).default(off),
});

// Return only non-sensitive diagnostics. Authentication is independent of trial permissions.
export function runtimePolicy(source: Source = process.env) {
  const config = publicConfig(source);
  const url = config.url ?? '';
  const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?\/?$/.test(url);
  const rawAppEnv = cleanEnv(source.APP_ENV);
  const inferredProduction =
    !rawAppEnv &&
    (source.CONTEXT === 'production' ||
      (source.NODE_ENV === 'production' && !source.CONTEXT && !local));
  const appEnv = inferredProduction ? 'production' : environment(rawAppEnv);
  const supabaseConfigured = isSupabaseConfigured(source);
  const issues: string[] = [];
  const parsed = modes.safeParse({
    IDENTITY_PROVIDER_MODE: cleanEnv(source.IDENTITY_PROVIDER_MODE),
    PAYMENT_PROVIDER_MODE: cleanEnv(source.PAYMENT_PROVIDER_MODE),
    AI_PROVIDER_MODE: cleanEnv(source.AI_PROVIDER_MODE),
    NOTIFICATION_PROVIDER_MODE: cleanEnv(source.NOTIFICATION_PROVIDER_MODE),
  });
  // A public value in a deployed Next bundle can differ from the function's runtime environment.
  // Only flag a mismatch when both build-inlined and runtime values exist and disagree (Netlify
  // commonly scopes NEXT_PUBLIC_* variables to Builds only, leaving them undefined at runtime).
  const runtimeUrl = cleanEnv(source.NEXT_PUBLIC_SUPABASE_URL);
  const runtimePublicApp = cleanEnv(source.NEXT_PUBLIC_APP_ENV);
  if ((runtimeUrl && url && runtimeUrl !== url) || (runtimePublicApp && config.app && runtimePublicApp !== config.app))
    issues.push('build_runtime_mismatch');
  const staging = cleanEnv(source.STAGING_SUPABASE_PROJECT_REF);
  const production = cleanEnv(source.PRODUCTION_SUPABASE_PROJECT_REF);
  const confirmed = (ref?: string) => !!ref && /^[a-z0-9]{20}$/.test(ref);
  const matches = (ref?: string) => confirmed(ref) &&
    (url === 'https://' + ref + '.supabase.co' || url === 'https://' + ref + '.supabase.co/');
  const effectivePublicApp =
    !config.app && appEnv === 'production' ? 'production' : environment(config.app);
  if (appEnv === 'unconfigured' || effectivePublicApp !== appEnv) issues.push('environment_mismatch');
  if (!supabaseConfigured) issues.push('supabase_missing');
  if (appEnv === 'development' && !local) issues.push('development_requires_loopback');
  if (appEnv === 'staging' && (!matches(staging) || !confirmed(production) || staging === production))
    issues.push('staging_target_mismatch');
  if (
    appEnv === 'production' &&
    ((production && (!matches(production) || staging === production)) ||
      (staging && matches(staging)))
  )
    issues.push('production_target_mismatch');

  // Netlify's branch deploy is the only supported hosted trial context.
  if ((source.CONTEXT && source.CONTEXT !== contexts[appEnv]) ||
      (appEnv === 'staging' && source.BRANCH && source.BRANCH !== 'develop') ||
      (appEnv === 'production' && source.BRANCH && source.BRANCH !== 'main'))
    issues.push('deploy_context_mismatch');

  const writeFlag = cleanEnv(source.ALLOW_SANDBOX_WRITES);
  const closedBetaFlag = cleanEnv(source.ALLOW_CLOSED_BETA_WORKFLOWS);
  const trialRequested = writeFlag === 'true';
  const closedBetaInProd = appEnv === 'production' && closedBetaFlag === 'true';
  const allMock = parsed.success && parsed.data.IDENTITY_PROVIDER_MODE === trial.identity &&
    parsed.data.PAYMENT_PROVIDER_MODE === trial.payment && parsed.data.AI_PROVIDER_MODE === trial.ai &&
    parsed.data.NOTIFICATION_PROVIDER_MODE === trial.notification;
  const allOff = parsed.success && Object.values(parsed.data).every(v => v === off);
  if (closedBetaFlag !== undefined && !['true', 'false'].includes(closedBetaFlag))
    issues.push('invalid_write_flag');
  if (closedBetaInProd && (!matches(production) || staging === production))
    issues.push('production_target_mismatch');
  if (!parsed.success || (trialRequested ? !allMock : !(allOff || (closedBetaInProd && allMock))))
    issues.push('provider_configuration_invalid');
  if (writeFlag !== undefined && !['true','false'].includes(writeFlag))
    issues.push('invalid_write_flag');
  if (trialRequested && appEnv === 'production') issues.push('production_forbids_trials');
  if ((trialRequested || closedBetaInProd) && (!source.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      source.SUPABASE_SERVICE_ROLE_KEY.trim() === config.anonKey ||
      source.SUPABASE_SERVICE_ROLE_KEY.includes('your-service-role')))
    issues.push('service_configuration_missing');
  const sandboxWrites =
    issues.length === 0 &&
    ((trialRequested && allMock && (appEnv === 'development' || appEnv === 'staging')) ||
      closedBetaInProd);
  return {
    appEnv, supabaseConfigured, issues, sandboxWrites,
    accountWrites: issues.length === 0 && (allOff || sandboxWrites),
    providers: sandboxWrites ? trial : disabled,
    liveServices: false,
  };
}

export function getProviderModes() {
  return runtimePolicy().providers;
}

export function getProviderEnv(source: Source = process.env) {
  const policy = runtimePolicy(source);
  if (policy.issues.some(issue => ['provider_configuration_invalid', 'production_forbids_trials',
      'invalid_write_flag'].includes(issue)) || policy.appEnv === 'unconfigured')
    throw new Error('SECURITY GUARD: Invalid environment or unsupported provider');
  return {
    APP_ENV: policy.appEnv,
    IDENTITY_PROVIDER_MODE: policy.providers.identity,
    PAYMENT_PROVIDER_MODE: policy.providers.payment,
    AI_PROVIDER_MODE: policy.providers.ai,
    NOTIFICATION_PROVIDER_MODE: policy.providers.notification,
  };
}

export function getServerEnv(source: Source = process.env) {
  const config = getSupabasePublicEnv(source);
  if (!config) throw new Error('Supabase configuration is missing');
  return {
    ...getProviderEnv(source),
    NEXT_PUBLIC_SUPABASE_URL: config.url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: config.anonKey,
    SUPABASE_SERVICE_ROLE_KEY: source.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  };
}
