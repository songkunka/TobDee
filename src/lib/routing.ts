import type { AppRole } from '@/features/auth/schemas';

export const BACK_OFFICE_ROLES: AppRole[] = [
  'admin',
  'reviewer',
  'finance_operator',
  'ethics_reviewer',
];

export interface RouteDecisionInput {
  roles: AppRole[];
  preferredNext?: string | null;
}

const AUTH_ENTRY_PATHS = ['/login', '/register', '/choose-role', '/auth/callback'];

function isUsablePreferredNext(
  preferredNext: string | null | undefined,
): preferredNext is string {
  if (!preferredNext) return false;
  if (!preferredNext.startsWith('/') || preferredNext.startsWith('//')) {
    return false;
  }
  return !AUTH_ENTRY_PATHS.some((prefix) => preferredNext.startsWith(prefix));
}

export function decidePostAuthRoute({
  roles,
  preferredNext,
}: RouteDecisionInput): string {
  const isBackOffice = roles.some((role) => BACK_OFFICE_ROLES.includes(role));

  if (isUsablePreferredNext(preferredNext)) {
    if (preferredNext.startsWith('/admin')) {
      return isBackOffice ? preferredNext : '/dashboard';
    }
    return preferredNext;
  }

  return isBackOffice ? '/admin' : '/dashboard';
}
