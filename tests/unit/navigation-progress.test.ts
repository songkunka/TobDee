import { describe, expect, it } from 'vitest';
import {
  formatNavigationTargetLabel,
  isTrackableNavigationLink,
} from '@/components/ui/navigation-utils';

describe('NavigationProgress link tracking filter', () => {
  const current = 'https://tobdee.netlify.app/my-surveys?tab=active';

  it('tracks genuine same-origin route navigations', () => {
    expect(isTrackableNavigationLink({ href: '/my-surveys/create', button: 0 }, current)).toBe(true);
    expect(isTrackableNavigationLink({ href: '/dashboard', button: 0 }, current)).toBe(true);
    expect(isTrackableNavigationLink({ href: '/my-surveys?tab=draft', button: 0 }, current)).toBe(true);
    expect(isTrackableNavigationLink({ href: 'https://tobdee.netlify.app/surveys', button: 0 }, current)).toBe(true);
  });

  it('ignores same-URL, hash-only, external, blank-target, download, or modified clicks', () => {
    expect(isTrackableNavigationLink({ href: '/my-surveys?tab=active', button: 0 }, current)).toBe(false);
    expect(isTrackableNavigationLink({ href: '/my-surveys?tab=active#section', button: 0 }, current)).toBe(false);
    expect(isTrackableNavigationLink({ href: '#budget', button: 0 }, current)).toBe(false);
    expect(isTrackableNavigationLink({ href: 'https://google.com', button: 0 }, current)).toBe(false);
    expect(isTrackableNavigationLink({ href: '/dashboard', target: '_blank', button: 0 }, current)).toBe(false);
    expect(isTrackableNavigationLink({ href: '/dashboard', hasDownload: true, button: 0 }, current)).toBe(false);
    expect(isTrackableNavigationLink({ href: '/dashboard', ctrlKey: true, button: 0 }, current)).toBe(false);
    expect(isTrackableNavigationLink({ href: '/dashboard', metaKey: true, button: 0 }, current)).toBe(false);
    expect(isTrackableNavigationLink({ href: '/dashboard', button: 1 }, current)).toBe(false);
    expect(isTrackableNavigationLink({ href: '/dashboard', defaultPrevented: true, button: 0 }, current)).toBe(false);
    expect(isTrackableNavigationLink({ href: 'mailto:test@example.com', button: 0 }, current)).toBe(false);
  });

  it('normalizes concise menu labels for the floating loading pill and skips verbose card text', () => {
    expect(formatNavigationTargetLabel('ผลลัพธ์และสถิติ')).toBe('ผลลัพธ์และสถิติ');
    expect(formatNavigationTargetLabel('← กลับไปแบบสอบถามของฉัน')).toBe('กลับไปแบบสอบถามของฉัน');
    expect(formatNavigationTargetLabel('  ตอบแบบสอบถาม   →  ')).toBe('ตอบแบบสอบถาม');
    expect(formatNavigationTargetLabel('')).toBeNull();
    expect(formatNavigationTargetLabel('→')).toBeNull();
    expect(
      formatNavigationTargetLabel(
        'โครงการสำรวจพฤติกรรมการซื้อสินค้าออนไลน์ของผู้บริโภคในประเทศไทย ประจำปี 2569',
      ),
    ).toBeNull();
  });
});
