import { getSupabasePublicEnv } from './env';
import { createBrowserClient } from '@supabase/ssr';

export function createSupabaseBrowserClient() {
  const config = getSupabasePublicEnv();
  if (!config) {
    throw new Error('Supabase browser configuration is missing.');
  }

  return createBrowserClient(config.url, config.anonKey);
}
