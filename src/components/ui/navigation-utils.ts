/**
 * Pure helper to determine whether a clicked anchor triggers a tracked Next.js
 * App Router navigation (same-origin, non-hash, different path/search, non-blank).
 */
export interface LinkClickCandidate {
  href: string | null;
  target?: string | null;
  hasDownload?: boolean;
  defaultPrevented?: boolean;
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

export function isTrackableNavigationLink(
  candidate: LinkClickCandidate,
  currentHref: string,
): boolean {
  if (candidate.defaultPrevented) return false;
  if (candidate.button !== undefined && candidate.button !== 0) return false;
  if (candidate.metaKey || candidate.ctrlKey || candidate.shiftKey || candidate.altKey) {
    return false;
  }
  if (candidate.hasDownload) return false;
  if (candidate.target && candidate.target !== '' && candidate.target !== '_self') {
    return false;
  }
  if (!candidate.href) return false;

  const raw = candidate.href.trim();
  if (!raw || raw.startsWith('#') || raw.startsWith('mailto:') || raw.startsWith('tel:') || raw.startsWith('javascript:')) {
    return false;
  }

  try {
    const current = new URL(currentHref);
    const next = new URL(raw, current);
    if (next.origin !== current.origin) return false;
    // Same path & query (only hash changed or identical URL) -> no server navigation
    if (next.pathname === current.pathname && next.search === current.search) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
