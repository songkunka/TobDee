import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { getSupabasePublicEnv } from '@/lib/env';
import { shouldUseSecureCookies } from '@/lib/security/hardening';

type CookieToSet = {
  name: string;
  value: string;
  options: CookieOptions;
};

export async function updateSession(request: NextRequest) {
  const response = NextResponse.next({ request });

  const config = getSupabasePublicEnv();
  if (!config) {
    return { response, user: null, supabase: null, configured: false };
  }

  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-'));

  if (!hasSupabaseCookie) {
    return { response, user: null, supabase: null, configured: true };
  }

  const secureCookie = shouldUseSecureCookies();
  const supabase = createServerClient(
    config.url,
    config.anonKey,
    {
      cookieOptions: {
        secure: secureCookie,
      },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet: CookieToSet[]) => {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            response.cookies.set(name, value, { ...options, secure: secureCookie });
          });
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { response, user, supabase, configured: true };
}
