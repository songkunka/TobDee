export interface SupabasePublicEnv {
  url: string;
  anonKey: string;
}

export function getSupabasePublicEnv(): SupabasePublicEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return null;
  }
  return { url, anonKey };
}

export function getSupabaseServiceRoleKey(): string | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function getProviderModes() {
  return {
    ai: process.env.AI_PROVIDER_MODE?.trim() || "mock",
    identity: process.env.IDENTITY_PROVIDER_MODE?.trim() || "mock",
    payment: process.env.PAYMENT_PROVIDER_MODE?.trim() || "sandbox",
    notification: process.env.NOTIFICATION_PROVIDER_MODE?.trim() || "mock",
  } as const;
}
