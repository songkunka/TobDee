import { describe, expect, it } from 'vitest';
import { areaOf, sharedPath, workPath } from '@/lib/workspace';
import { sanitizeNextPath } from '@/lib/routing';

describe('workspace navigation', () => {
  it.each(['/surveys', '/wallet', '/history', '/my-surveys', '/my-surveys/create', '/my-surveys/project-1'])(
    'keeps %s across shared pages and sign-in', task => {
      for (const path of ['/profile', '/privacy-settings', '/kyc', '/onboarding']) {
        const href = sharedPath(path, task);
        expect(sanitizeNextPath(href)).toBe(href);
        const url = new URL(href, 'https://example.org');
        expect(workPath(url.pathname, url.searchParams.get('from'))).toBe(task);
      }
    },
  );

  it('uses the deep link over a conflicting return path', () => {
    expect(workPath('/my-surveys/project-1', '/history')).toBe('/my-surveys/project-1');
    expect(workPath('/surveys', '/my-surveys')).toBe('/surveys');
  });

  it.each(['//example.org','/my-surveys/..','/my-surveys-old','/admin','/profile','/login', null])(
    'rejects an invalid return path %s', value => {
      expect(areaOf(value)).toBeNull();
      expect(sharedPath('/profile', value)).toBe('/profile');
      expect(workPath('/profile', value)).toBe('/dashboard');
    },
  );
});
