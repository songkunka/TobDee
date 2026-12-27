import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderBlocksSvg, resolveBlocksAvatar } from '@winkfold/avatars/blocks';
import {
  normalizeAvatarSrc,
  resolveAvatarSeed,
  TOBDEE_AVATAR_PALETTE,
} from '@/components/ui/user-avatar-utils';

describe('UserAvatar (Winkfold integration)', () => {
  it('resolves deterministic avatar seed prioritizing userId over displayName', () => {
    expect(resolveAvatarSeed('user-123', 'สมชาย')).toBe('user-123');
    expect(resolveAvatarSeed('  user-123  ', 'สมชาย')).toBe('user-123');
    expect(resolveAvatarSeed('', 'สมชาย')).toBe('สมชาย');
    expect(resolveAvatarSeed(null, '  สมหญิง  ')).toBe('สมหญิง');
    expect(resolveAvatarSeed(null, null)).toBe('tobdee-member');
    expect(resolveAvatarSeed('   ', '   ')).toBe('tobdee-member');
  });

  it('normalizes optional uploaded avatar URLs cleanly', () => {
    expect(normalizeAvatarSrc('/api/v1/profile/avatar?v=123')).toBe('/api/v1/profile/avatar?v=123');
    expect(normalizeAvatarSrc('  /api/v1/profile/avatar?v=123  ')).toBe('/api/v1/profile/avatar?v=123');
    expect(normalizeAvatarSrc('')).toBeNull();
    expect(normalizeAvatarSrc('   ')).toBeNull();
    expect(normalizeAvatarSrc(null)).toBeNull();
    expect(normalizeAvatarSrc(undefined)).toBeNull();
  });

  it('uses valid hex colors in TOBDEE_AVATAR_PALETTE and renders deterministic CSP-safe SVG', () => {
    for (const hex of TOBDEE_AVATAR_PALETTE) {
      expect(hex).toMatch(/^#[0-9A-F]{6}$/i);
    }

    const first = resolveBlocksAvatar({
      name: 'user-tobdee-01',
      colors: TOBDEE_AVATAR_PALETTE,
      shape: 'circle',
    });
    const second = resolveBlocksAvatar({
      name: 'user-tobdee-01',
      colors: TOBDEE_AVATAR_PALETTE,
      shape: 'circle',
    });
    expect(first.id).toBe(second.id);
    expect(first.color).toBe(second.color);
    expect(TOBDEE_AVATAR_PALETTE).toContain(first.color);

    const svg = renderBlocksSvg({
      name: 'user-tobdee-01',
      size: 38,
      shape: 'circle',
      colors: TOBDEE_AVATAR_PALETTE,
      embedStyles: false,
    });
    expect(svg).toContain('<svg');
    expect(svg).toContain('data-wf-pack="blocks"');
    expect(svg).not.toContain('<style');
  });

  it('prevents sidebar profile menu chevron rule from rotating nested avatar SVG', () => {
    const cssPath = path.resolve(process.cwd(), 'src/components/profile-ui/respondent.css');
    const css = fs.readFileSync(cssPath, 'utf8');
    expect(css).toContain('.td-profile-menu[open] summary > svg');
    expect(css).not.toMatch(/\.td-profile-menu\[open\]\s+summary\s+svg\b/);
  });

  it('keeps decorative/non-interactive mode inside button and summary triggers', () => {
    const profileShell = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/profile-ui/ProfileShell.tsx'),
      'utf8',
    );
    const avatarUploader = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/(app)/profile/AvatarUploader.tsx'),
      'utf8',
    );

    expect(profileShell).toContain('<UserAvatar');
    expect(profileShell).toContain('decorative');
    expect(profileShell).not.toMatch(/<UserAvatar[\s\S]*?interactive(?!=\{false\})/);

    expect(avatarUploader).toContain('<UserAvatar');
    expect(avatarUploader).toContain('decorative');
    expect(avatarUploader).not.toMatch(/<UserAvatar[\s\S]*?interactive(?!=\{false\})/);
  });
});
