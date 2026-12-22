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
});
