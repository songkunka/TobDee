import { cache } from 'react';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import type { AppRole } from '@/features/auth/schemas';
import {
  BACK_OFFICE_ROLES,
  decidePostAuthRoute,
} from '@/lib/routing';
import { isStrictAvatarPath } from '@/lib/security/hardening';

export { BACK_OFFICE_ROLES, decidePostAuthRoute };

export interface AuthenticatedContext {
  userId: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
  status: string;
  roles: AppRole[];
  isDemoAccount: boolean;
  hasSeenCreatorOnboarding: boolean;
}

// React cache is scoped to this server render. Never persist sessions between requests.
export const getVerifiedViewer = cache(async () => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user ? { userId: user.id, user, supabase } : null;
});

export const getViewerProfile = cache(async () => {
  const viewer = await getVerifiedViewer();
  if (!viewer) return null;
  return viewer.supabase
    .from('users')
    .select('display_name, status, is_demo_account, has_seen_creator_onboarding')
    .eq('id', viewer.userId)
    .maybeSingle();
});

export const getAuthenticatedContext = cache(
  async (): Promise<AuthenticatedContext | null> => {
    const viewer = await getVerifiedViewer();
    if (!viewer) return null;
    const { supabase, user } = viewer;
    const [account, { data: roleRows }] = await Promise.all([
      getViewerProfile(),
      supabase.from('user_roles').select('role').eq('user_id', user.id),
    ]);
    const profile = account?.data;
    if (profile?.status && profile.status !== 'active') {
      return null;
    }

    const roles = (roleRows ?? []).map((row) => row.role as AppRole);
    const fallbackName =
      typeof user.user_metadata?.display_name === 'string' &&
      user.user_metadata.display_name.trim()
        ? user.user_metadata.display_name.trim()
        : 'ผู้ใช้งาน';

    const appMeta =
      user.app_metadata && typeof user.app_metadata === 'object'
        ? (user.app_metadata as Record<string, unknown>)
        : {};
    const userMeta =
      user.user_metadata && typeof user.user_metadata === 'object'
        ? (user.user_metadata as Record<string, unknown>)
        : {};
    const trustedPath = isStrictAvatarPath(appMeta.avatar_path, user.id)
      ? appMeta.avatar_path
      : isStrictAvatarPath(userMeta.avatar_path, user.id)
        ? userMeta.avatar_path
        : null;
    const rawAvatarTs =
      typeof appMeta.avatar_updated_at === 'number'
        ? appMeta.avatar_updated_at
        : typeof userMeta.avatar_updated_at === 'number'
          ? userMeta.avatar_updated_at
          : 1;
    const avatarUrl = trustedPath
      ? `/api/v1/profile/avatar?v=${rawAvatarTs}`
      : null;

    return {
      userId: user.id,
      email: user.email ?? null,
      displayName: profile?.display_name ?? fallbackName,
      avatarUrl,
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
