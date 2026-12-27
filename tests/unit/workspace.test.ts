import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { activeProjectIdOf, areaOf, sharedPath, workPath } from '@/lib/workspace';
import { sanitizeNextPath } from '@/lib/routing';

describe('workspace navigation', () => {
  it.each([
    '/surveys',
    '/wallet',
    '/history',
    '/my-surveys',
    '/my-surveys/create',
    '/my-surveys/analytics',
    '/my-surveys/billing',
    '/my-surveys/project-1',
    '/my-surveys/project-1/edit',
    '/my-surveys/project-1/responses',
    '/my-surveys/project-1/settings',
  ])(
    'keeps %s across shared pages and sign-in', task => {
      for (const path of ['/profile', '/privacy-settings', '/kyc', '/onboarding']) {
        const href = sharedPath(path, task);
        expect(sanitizeNextPath(href)).toBe(href);
        const url = new URL(href, 'https://example.org');
        expect(workPath(url.pathname, url.searchParams.get('from'))).toBe(task);
      }
    },
  );

  it('extracts active project IDs only for real project routes', () => {
    expect(activeProjectIdOf('/my-surveys/project-1')).toBe('project-1');
    expect(activeProjectIdOf('/my-surveys/project-1/edit')).toBe('project-1');
    expect(activeProjectIdOf('/my-surveys/project-1/responses')).toBe('project-1');
    expect(activeProjectIdOf('/my-surveys/project-1/settings')).toBe('project-1');
    expect(activeProjectIdOf('/my-surveys')).toBeNull();
    expect(activeProjectIdOf('/my-surveys/create')).toBeNull();
    expect(activeProjectIdOf('/my-surveys/analytics')).toBeNull();
    expect(activeProjectIdOf('/my-surveys/billing')).toBeNull();
  });

  it('uses the deep link over a conflicting return path', () => {
    expect(workPath('/my-surveys/project-1', '/history')).toBe('/my-surveys/project-1');
    expect(workPath('/my-surveys/project-1/settings', '/history')).toBe('/my-surveys/project-1/settings');
    expect(workPath('/surveys', '/my-surveys')).toBe('/surveys');
  });

  it.each([
    '//example.org',
    '/my-surveys/..',
    '/my-surveys-old',
    '/my-surveys/create/edit',
    '/my-surveys/analytics/settings',
    '/my-surveys/project-1/unknown',
    '/admin',
    '/profile',
    '/login',
    null,
  ])(
    'rejects an invalid return path %s', value => {
      expect(areaOf(value)).toBeNull();
      expect(sharedPath('/profile', value)).toBe('/profile');
      expect(workPath('/profile', value)).toBe('/dashboard');
    },
  );

  it('uses distinct namespaced React keys in ProfileShell so /wallet never collides with profileMenu', () => {
    const shell = readFileSync(
      resolve(process.cwd(), 'src/components/profile-ui/ProfileShell.tsx'),
      'utf8',
    );
    expect(shell).toContain("key={'nav:' + href}");
    expect(shell).toContain("key={'profile:' + pathname}");
  });
});
