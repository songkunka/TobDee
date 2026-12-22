import { areaOf, sharedPath } from './workspace';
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

const RETURN_PAGES = new Set([
  '/dashboard', '/surveys', '/wallet', '/history', '/kyc', '/privacy-settings',
  '/admin', '/profile', '/my-surveys', '/reset-password',
  '/profile/researcher', '/profile/respondent',
  '/respondent', '/respondent/home', '/respondent/kyc', '/respondent/privacy',
  '/respondent/profile', '/respondent/surveys', '/respondent/wallet',
  '/researcher', '/researcher/billing', '/researcher/home', '/researcher/profile',
  '/researcher/projects', '/onboarding/respondent', '/onboarding/researcher',
]);

// Only application pages can be a return target. Keep nested next limited to onboarding.
export function onboardingTarget(value: unknown) {
  return value === '/surveys' || value === '/my-surveys/create' ? value : null;
}

const SURVEY_DETAIL_PATH =
  /^\/surveys\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function sanitizeNextPath(value: unknown): string {
  if (typeof value !== 'string') return '/dashboard';
  const [path, query] = value.split('?');
  const params = new URLSearchParams(query);
  const shared = sharedPath(path, params.get('from'));
  if (shared !== path) return shared;
  if (path === '/onboarding') {
    const target = onboardingTarget(params.get('next'));
    const parts: string[] = [];
    if (params.get('welcome') === '1') parts.push('welcome=1');
    if (target) parts.push('next=' + target);
    return parts.length ? `${path}?${parts.join('&')}` : path;
  }
  if (SURVEY_DETAIL_PATH.test(value)) {
    return value;
  }
  return RETURN_PAGES.has(value) || areaOf(value) === 'collect' ? value : '/dashboard';
}

export function authCallbackUrl(origin: string, next: string) {
  const url = new URL('/auth/callback', origin);
  url.searchParams.set('next', sanitizeNextPath(next));
  return url.href;
}

export function decidePostAuthRoute({
  roles,
  preferredNext,
}: RouteDecisionInput): string {
  const isBackOffice = roles.some((role) => BACK_OFFICE_ROLES.includes(role));

  if (preferredNext) {
    preferredNext = sanitizeNextPath(preferredNext);
    if (preferredNext.startsWith('/admin')) {
      return isBackOffice ? preferredNext : '/dashboard';
    }
    return preferredNext;
  }

  return isBackOffice ? '/admin' : '/dashboard';
}
