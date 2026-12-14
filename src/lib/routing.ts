import type { AppRole } from '@/features/auth/schemas';

export const ACTIVE_ROLE_COOKIE = 'tb_active_role';

export const BACK_OFFICE_ROLES: AppRole[] = [
  'admin',
  'reviewer',
  'finance_operator',
];

export interface RouteDecisionInput {
  roles: AppRole[];
  activeRoleCookie?: string | null;
  respondentOnboarded: boolean;
  researcherOnboarded: boolean;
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
  activeRoleCookie,
  respondentOnboarded,
  researcherOnboarded,
  preferredNext,
}: RouteDecisionInput): string {
  const hasRespondent = roles.includes('respondent');
  const hasResearcher = roles.includes('researcher');
  const isBackOffice = roles.some((role) => BACK_OFFICE_ROLES.includes(role));

  if (!hasRespondent && !hasResearcher) {
    return isBackOffice ? '/admin' : '/choose-role';
  }

  let activeRole: 'respondent' | 'researcher';
  if (activeRoleCookie === 'researcher' && hasResearcher) {
    activeRole = 'researcher';
  } else if (activeRoleCookie === 'respondent' && hasRespondent) {
    activeRole = 'respondent';
  } else {
    activeRole = hasRespondent ? 'respondent' : 'researcher';
  }

  if (isUsablePreferredNext(preferredNext)) {
    if (preferredNext.startsWith('/researcher') && hasResearcher) {
      return preferredNext;
    }
    if (preferredNext.startsWith('/respondent') && hasRespondent) {
      return preferredNext;
    }
    if (preferredNext.startsWith('/onboarding/researcher') && hasResearcher) {
      return preferredNext;
    }
    if (preferredNext.startsWith('/onboarding/respondent') && hasRespondent) {
      return preferredNext;
    }
    if (preferredNext.startsWith('/admin') && isBackOffice) {
      return preferredNext;
    }
  }

  if (activeRole === 'respondent') {
    return respondentOnboarded ? '/respondent/home' : '/onboarding/respondent';
  }

  return researcherOnboarded ? '/researcher/home' : '/onboarding/researcher';
}
