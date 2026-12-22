export type Area = 'answer' | 'collect';

export const homes = { answer: '/dashboard', collect: '/my-surveys' };
const answerPages = new Set(['/dashboard', '/surveys', '/history', '/wallet']);
const collectTopPages = new Set([
  '/my-surveys',
  '/my-surveys/create',
  '/my-surveys/analytics',
  '/my-surveys/billing',
]);
const reservedProjectSlugs = new Set(['create', 'analytics', 'billing']);
const projectPathPattern = /^\/my-surveys\/([a-zA-Z0-9_-]+)(?:\/(edit|responses|analytics|settings))?$/;
const sharedPages = new Set(['/profile', '/privacy-settings', '/kyc', '/onboarding']);

export function activeProjectIdOf(path: unknown): string | null {
  if (typeof path !== 'string') return null;
  const match = projectPathPattern.exec(path);
  if (!match) return null;
  const id = match[1];
  return reservedProjectSlugs.has(id) ? null : id;
}

export function areaOf(path: unknown): Area | null {
  if (typeof path !== 'string') return null;
  if (answerPages.has(path)) return 'answer';
  if (collectTopPages.has(path)) return 'collect';
  return activeProjectIdOf(path) ? 'collect' : null;
}

export function sharedPath(path: string, from: unknown) {
  return sharedPages.has(path) && typeof from === 'string' && areaOf(from)
    ? path + '?from=' + encodeURIComponent(from)
    : path;
}

export function workPath(path: string, from: string | null) {
  if (areaOf(path)) return path;
  return from && areaOf(from) ? from : homes.answer;
}
