'use client';

import { BlocksAvatar } from '@winkfold/avatars/blocks';
import '@winkfold/avatars/styles/blocks.css';
import {
  normalizeAvatarSrc,
  resolveAvatarSeed,
  TOBDEE_AVATAR_PALETTE,
} from './user-avatar-utils';

export interface UserAvatarProps {
  /** Deterministic seed (prefer userId so the character stays identical across all pages). */
  seed?: string | null;
  /** User display name used for alt text and fallback seed. */
  name?: string | null;
  /** Optional uploaded photo URL; falls back seamlessly to the Winkfold SVG if missing or broken. */
  src?: string | null;
  /** Pixel number or CSS length (e.g. 38 or "100%"). */
  size?: number | string;
  /** Animation mode. Defaults to "auto" (respects prefers-reduced-motion). */
  motion?: 'auto' | 'hover' | 'always' | 'off';
  /** Enable cursor eye-tracking & click pop. Must be false inside <button> or <summary>. */
  interactive?: boolean;
  /** Mark decorative when wrapped inside an already-labelled button or summary. */
  decorative?: boolean;
  className?: string;
}

export function UserAvatar({
  seed,
  name,
  src,
  size = 38,
  motion = 'auto',
  interactive = false,
  decorative = false,
  className,
}: UserAvatarProps) {
  const resolvedSeed = resolveAvatarSeed(seed, name);
  const safeSrc = normalizeAvatarSrc(src);
  const label = name?.trim() || 'รูปโปรไฟล์ผู้ใช้';
  const allowInteractive = interactive && !decorative;

  return (
    <BlocksAvatar
      name={resolvedSeed}
      src={safeSrc}
      alt={decorative ? '' : label}
      size={size}
      shape="circle"
      colors={TOBDEE_AVATAR_PALETTE}
      motion={motion}
      interactive={allowInteractive}
      embedStyles={false}
      title={decorative ? false : label}
      role={decorative ? 'presentation' : undefined}
      aria-hidden={decorative ? true : undefined}
      className={className}
      style={{ display: 'block' }}
    />
  );
}
