import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const readSrc = (relPath: string) =>
  readFileSync(resolve(process.cwd(), relPath), 'utf8');

describe('Motion & UI craft standards', () => {
  it('defines shared motion easing tokens in palette.css', () => {
    const palette = readSrc('src/components/brand/palette.css');
    expect(palette).toContain('--ease-out: cubic-bezier(0.23, 1, 0.32, 1);');
    expect(palette).toContain('--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);');
    expect(palette).toContain('--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);');
  });

  it('uses GPU scaleX transforms instead of layout width transitions on progress bars', () => {
    const cssFiles = [
      'src/app/onboarding/onboarding.css',
      'src/components/surveys/collector-pages.css',
      'src/components/surveys/project-analytics.css',
      'src/components/surveys/survey-runner.css',
    ];
    for (const file of cssFiles) {
      const css = readSrc(file);
      expect(css, `${file} should not transition layout width`).not.toMatch(
        /transition:[^;]*\bwidth\b/,
      );
      expect(css, `${file} should set transform-origin: left center`).toContain(
        'transform-origin: left center;',
      );
    }
  });

  it('uses interruptible @starting-style transitions on navigation pill, notification panel, and toasts', () => {
    const globals = readSrc('src/app/globals.css');
    expect(globals).not.toContain('animation: td-pill-in');
    expect(globals).toContain('@starting-style');

    const notifications = readSrc('src/components/notifications/notifications.css');
    expect(notifications).toContain('transform-origin: top right;');
    expect(notifications).not.toContain('@keyframes ntfDropIn');
    expect(notifications).not.toContain('@keyframes ntfToastRise');
    expect(notifications).toContain('@starting-style');
  });

  it('anchors InfoTip popover scaling to its dynamic trigger arrow', () => {
    const infoTip = readSrc('src/components/ui/info-tip.css');
    expect(infoTip).toContain('transform-origin: var(--td-tip-arrow-x, 50%) bottom;');
    expect(infoTip).toContain('transform-origin: var(--td-tip-arrow-x, 50%) top;');
    expect(infoTip).toContain('scale(0.95)');
  });

  it('honors prefers-reduced-motion on admin loading indicator', () => {
    const adminLoading = readSrc('src/app/admin/loading.tsx');
    expect(adminLoading).toContain('motion-reduce:animate-none');
  });
});
