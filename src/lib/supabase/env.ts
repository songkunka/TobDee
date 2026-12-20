export { getProviderModes, getSupabasePublicEnv } from '@/lib/env';

export function getSupabaseServiceRoleKey(): string | null {
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;
}
