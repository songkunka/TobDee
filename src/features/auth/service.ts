import { cache } from 'react';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import type { AppRole } from '@/features/auth/schemas';
import {
  BACK_OFFICE_ROLES,
  decidePostAuthRoute,
} from '@/lib/routing';

export { BACK_OFFICE_ROLES, decidePostAuthRoute };

export interface AuthenticatedContext {
  userId: string;
  email: string | null;
  displayName: string;
  status: string;
  roles: AppRole[];
  isDemoAccount: boolean;
  hasSeenCreatorOnboarding: boolean;
}

export const getAuthUser = cache(async () => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user ?? null;
});

export const getUserProfileRow = cache(async (userId: string) => {
  const supabase = await createSupabaseServerClient();
  return supabase
    .from('users')
    .select('display_name, status, is_demo_account, has_seen_creator_onboarding')
    .eq('id', userId)
    .maybeSingle();
});

export const getAuthenticatedContext = cache(
  async (): Promise<AuthenticatedContext | null> => {
    const user = await getAuthUser();
    if (!user) {
      return null;
    }

    const supabase = await createSupabaseServerClient();
    const [{ data: profile }, { data: roleRows }] = await Promise.all([
      getUserProfileRow(user.id),
      supabase.from('user_roles').select('role').eq('user_id', user.id),
    ]);

    const roles = (roleRows ?? []).map((row) => row.role as AppRole);
    const fallbackName =
      typeof user.user_metadata?.display_name === 'string' &&
      user.user_metadata.display_name.trim()
        ? user.user_metadata.display_name.trim()
        : 'ผู้ใช้งาน';

    return {
      userId: user.id,
      email: user.email ?? null,
      displayName: profile?.display_name ?? fallbackName,
      status: profile?.status ?? 'active',
      roles,
      isDemoAccount: Boolean(profile?.is_demo_account),
      hasSeenCreatorOnboarding: Boolean(profile?.has_seen_creator_onboarding),
    };
  },
);

export async function resolvePostAuthRoute(
  userId: string,
  preferredNext?: string | null,
  knownRoles?: AppRole[],
): Promise<string> {
  if (!isSupabaseConfigured()) {
    return '/login?reason=supabase_not_configured';
  }

  const supabase = await createSupabaseServerClient();
  const roleRowsResult = knownRoles
    ? { data: null }
    : await supabase.from('user_roles').select('role').eq('user_id', userId);

  const roles =
    knownRoles ?? (roleRowsResult.data ?? []).map((row) => row.role as AppRole);

  return decidePostAuthRoute({
    roles,
    preferredNext,
  });
}

export function hasRole(roles: AppRole[], target: AppRole): boolean {
  return roles.includes(target);
}

export function hasAnyBackOfficeRole(roles: AppRole[]): boolean {
  return roles.some((role) => BACK_OFFICE_ROLES.includes(role));
}
