/**
 * Pure helpers for tracking Next.js App Router navigations and deriving clean,
 * concise status labels for the loading motion feedback layer.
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
  if (
    !raw ||
    raw.startsWith('#') ||
    raw.startsWith('mailto:') ||
    raw.startsWith('tel:') ||
    raw.startsWith('javascript:')
  ) {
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

/**
 * Normalizes a clicked menu/link label for the floating loading status pill.
 * Returns null for empty or overly long card texts so the UI falls back cleanly.
 */
export function formatNavigationTargetLabel(rawLabel?: string | null): string | null {
  if (!rawLabel) return null;
  const cleaned = rawLabel
    .replace(/[←→↑↓]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 2 || cleaned.length > 32) {
    return null;
  }
  return cleaned;
}

/**
 * Extracts a concise visible label from an anchor element, preferring an
 * explicit `data-nav-label` attribute to avoid hidden responsive/sr-only text.
 */
export function extractAnchorNavigationLabel(anchor: HTMLAnchorElement): string | null {
  const explicit = anchor.getAttribute('data-nav-label');
  if (explicit) {
    return formatNavigationTargetLabel(explicit);
  }
  const ariaLabel = anchor.getAttribute('aria-label');
  const visibleText =
    typeof anchor.innerText === 'string' && anchor.innerText.trim().length > 0
      ? anchor.innerText
      : anchor.textContent;
  return formatNavigationTargetLabel(visibleText) ?? formatNavigationTargetLabel(ariaLabel);
}
