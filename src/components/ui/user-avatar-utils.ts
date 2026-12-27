export const TOBDEE_AVATAR_PALETTE = [
  '#1FA383',
  '#38BDF8',
  '#818CF8',
  '#F59E0B',
  '#F472B6',
  '#34D399',
  '#A78BFA',
  '#FB923C',
] as const;

export function resolveAvatarSeed(
  seed?: string | null,
  displayName?: string | null,
): string {
  const primary = seed?.trim();
  if (primary) return primary;
  const fallback = displayName?.trim();
  if (fallback) return fallback;
  return 'tobdee-member';
}

export function normalizeAvatarSrc(src?: string | null): string | null {
  const trimmed = src?.trim();
  return trimmed ? trimmed : null;
}
