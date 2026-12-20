import { createClient } from '@supabase/supabase-js';
import { getSupabasePublicEnv, getSupabaseServiceRoleKey } from './env';

export function createSupabaseAdminClient() {
  const env = getSupabasePublicEnv();
  const key = getSupabaseServiceRoleKey();
  if (!env || !key) {
    return null;
  }

  return createClient(env.url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
