import { cookies, headers } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { shouldUseSecureCookies } from "@/lib/security/hardening";
import { getSupabasePublicEnv, getSupabaseServiceRoleKey } from "./env";

async function readBearerToken(): Promise<string | null> {
  try {
    const headerStore = await headers();
    const auth = headerStore.get("authorization");
    if (!auth) return null;
    const match = auth.match(/^Bearer\s+(.+)$/i);
    return match?.[1]?.trim() || null;
  } catch {
    return null;
  }
}

export async function createSupabaseServerClient() {
  const env = getSupabasePublicEnv();
  if (!env) {
    return null;
  }

  // Support React Native / Mobile clients sending Authorization: Bearer <access_token>
  const bearerToken = await readBearerToken();
  if (bearerToken) {
    return createClient(env.url, env.anonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      global: {
        headers: {
          Authorization: `Bearer ${bearerToken}`,
        },
      },
    });
  }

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
      setAll(
        cookiesToSet: Array<{
          name: string;
          value: string;
          options?: Parameters<typeof cookieStore.set>[2];
        }>,
      ) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, { ...options, secure: secureCookie });
          }
        } catch {
          // Called from a Server Component where cookies are read-only.
        }
      },
    },
  });
}

/**
 * Server-only privileged client.
 * NEVER import this module into Client Components or expose its key to browsers.
 * Required strictly for controlled server workflows (e.g. identity_vault access, audit logs).
 */
export function createSupabaseAdminClient() {
  const env = getSupabasePublicEnv();
  const serviceKey = getSupabaseServiceRoleKey();
  if (!env || !serviceKey) {
    return null;
  }

  return createClient(env.url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
