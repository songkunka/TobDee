import { cache } from 'react';
import { cookies } from 'next/headers';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import type { AppRole } from '@/features/auth/schemas';
import {
  ACTIVE_ROLE_COOKIE,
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
}

export const getAuthenticatedContext = cache(
  async (): Promise<AuthenticatedContext | null> => {
    if (!isSupabaseConfigured()) {
      return null;
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return null;
    }

    const [{ data: profile }, { data: roleRows }] = await Promise.all([
      supabase
        .from('users')
        .select('display_name, status, is_demo_account')
        .eq('id', user.id)
        .maybeSingle(),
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
  const cookieStore = await cookies();
  const activeRoleCookie = cookieStore.get(ACTIVE_ROLE_COOKIE)?.value ?? null;

  const [roleRowsResult, { data: respondentRow }, { data: researcherRow }] =
    await Promise.all([
      knownRoles
        ? Promise.resolve({ data: null })
        : supabase.from('user_roles').select('role').eq('user_id', userId),
      supabase
        .from('respondent_profiles')
        .select('onboarding_completed_at')
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('researcher_profiles')
        .select('id')
        .eq('user_id', userId)
        .maybeSingle(),
    ]);

  const roles =
    knownRoles ?? (roleRowsResult.data ?? []).map((row) => row.role as AppRole);

  return decidePostAuthRoute({
    roles,
    activeRoleCookie,
    respondentOnboarded: Boolean(respondentRow?.onboarding_completed_at),
    researcherOnboarded: Boolean(researcherRow?.id),
    preferredNext,
  });
}

export function hasRole(roles: AppRole[], target: AppRole): boolean {
  return roles.includes(target);
}

export function hasAnyBackOfficeRole(roles: AppRole[]): boolean {
  return roles.some((role) => BACK_OFFICE_ROLES.includes(role));
}
