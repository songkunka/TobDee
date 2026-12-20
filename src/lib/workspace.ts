export type Area = 'answer' | 'collect';

export const homes = { answer: '/dashboard', collect: '/my-surveys' };
const answerPages = new Set(['/dashboard', '/surveys', '/history', '/wallet']);
const sharedPages = new Set(['/profile', '/privacy-settings', '/kyc', '/onboarding']);

export function areaOf(path: unknown): Area | null {
  if (typeof path !== 'string') return null;
  if (answerPages.has(path)) return 'answer';
  return /^\/my-surveys(?:\/[a-zA-Z0-9_-]+(?:\/edit)?)?$/.test(path) ? 'collect' : null;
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
