import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
  parseThemeMode,
} from '@/lib/theme';

describe('TobDee Theme Mode', () => {
  it('parses dark explicitly and defaults safely to light', () => {
    expect(parseThemeMode('dark')).toBe('dark');
    expect(parseThemeMode('light')).toBe('light');
    expect(parseThemeMode(null)).toBe('light');
    expect(parseThemeMode('system')).toBe('light');
    expect(parseThemeMode('')).toBe('light');
  });

  it('references the canonical storage key in the FOUC-prevention init script', () => {
    expect(THEME_INIT_SCRIPT).toContain(THEME_STORAGE_KEY);
    expect(THEME_INIT_SCRIPT).toContain('dataset.theme');
    expect(THEME_INIT_SCRIPT).toContain('colorScheme');
  });

  it('defines dedicated dark-mode surfaces for the public landing page', () => {
    const landingCss = readFileSync(
      resolve(process.cwd(), 'src/components/selling-replica/styles/tobdee-landing.css'),
      'utf8',
    );
    expect(landingCss).toContain('[data-theme="dark"] .tb-landing-root');
    expect(landingCss).toContain('background: var(--td-canvas);');
    expect(landingCss).not.toMatch(/\.tb-collect-lead\s*\{[^}]*var\(--td-tint-hover\)/);
  });

  it('auto-swaps the stacked Auth BrandLogo to white in dark mode', () => {
    const brandLogo = readFileSync(
      resolve(process.cwd(), 'src/components/brand/BrandLogo.tsx'),
      'utf8',
    );
    const stackedReverse = readFileSync(
      resolve(process.cwd(), 'public/brand/td-stacked-reverse.svg'),
      'utf8',
    );
    expect(brandLogo).toContain('/brand/td-stacked-reverse.svg');
    expect(stackedReverse).toContain('fill="#fff"');
  });

  it('defines visual-comfort tokens separating button fills from readable emerald ink', () => {
    const palette = readFileSync(
      resolve(process.cwd(), 'src/components/brand/palette.css'),
      'utf8',
    );
    const darkTheme = readFileSync(
      resolve(process.cwd(), 'src/components/brand/dark-theme.css'),
      'utf8',
    );
    expect(palette).toContain('--td-surface: #fcfdfd;');
    expect(palette).toContain('--td-emerald-ink: #106551;');
    expect(darkTheme).toContain('--td-canvas: #101a2b;');
    expect(darkTheme).toContain('--td-emerald-ink: #5fd3b0;');
  });
});
