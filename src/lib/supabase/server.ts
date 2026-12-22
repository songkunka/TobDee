import { cookies } from 'next/headers';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { getSupabasePublicEnv } from '@/lib/env';
import { shouldUseSecureCookies } from '@/lib/security/hardening';

type CookieToSet = {
  name: string;
  value: string;
  options: CookieOptions;
};

export async function createSupabaseServerClient() {
  const env = getSupabasePublicEnv();
  if (!env) throw new Error('Supabase configuration is missing');
  const cookieStore = await cookies();

  const secureCookie = shouldUseSecureCookies();
  return createServerClient(env.url, env.anonKey, {
    cookieOptions: {
      secure: secureCookie,
    },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, { ...options, secure: secureCookie });
          });
        } catch {
          // Called from a Server Component where setting cookies is a no-op;
          // middleware handles session token refresh.
        }
      },
    },
  });
}
