import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => React.createElement('a', { href, ...props }, children),
}));

vi.mock('@/components/brand/DeeDee', () => ({
  DeeDee: ({ pose, placement }: { pose: string; placement: string }) =>
    React.createElement('img', {
      'data-deedee': pose,
      'data-placement': placement,
      alt: '',
      'aria-hidden': 'true',
    }),
}));

import {
  EmptyState,
  ErrorState,
  FieldError,
  LoadingSkeleton,
  SlowLoadNotice,
} from '@/components/ui/StateBlocks';

describe('Shared UX/UI State Primitives (StateBlocks)', () => {
  it('renders FieldError with role="alert", id, non-color icon, and recovery hint', () => {
    expect(renderToStaticMarkup(React.createElement(FieldError, { id: 'email-err', message: null }))).toBe('');
    expect(renderToStaticMarkup(React.createElement(FieldError, { id: 'email-err', message: '' }))).toBe('');

    const html = renderToStaticMarkup(
      React.createElement(FieldError, {
        id: 'email-err',
        message: 'รูปแบบอีเมลไม่ถูกต้อง',
        hint: 'ตัวอย่าง: name@example.com',
      }),
    );
    expect(html).toContain('id="email-err"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('<svg');
    expect(html).toContain('รูปแบบอีเมลไม่ถูกต้อง');
    expect(html).toContain('ตัวอย่าง: name@example.com');
  });

  it('distinguishes EmptyState variants (no-data vs no-results vs blocked) with clear actions', () => {
    const noDataHtml = renderToStaticMarkup(
      React.createElement(EmptyState, {
        variant: 'no-data',
        mascot: 'rest',
        title: 'ยังไม่มีแบบสอบถามที่ตรงกับโปรไฟล์',
        description: 'ลองอัปเดตข้อมูลจับคู่แบบสอบถามเพื่อเพิ่มโอกาส',
        primaryAction: { label: 'ตั้งค่าโปรไฟล์', href: '/onboarding' },
      }),
    );
    expect(noDataHtml).toContain('data-variant="no-data"');
    expect(noDataHtml).toContain('role="status"');
    expect(noDataHtml).toContain('data-deedee="rest"');
    expect(noDataHtml).toContain('href="/onboarding"');

    const noResultsHtml = renderToStaticMarkup(
      React.createElement(EmptyState, {
        variant: 'no-results',
        mascot: 'search',
        title: 'ไม่พบรายการที่ตรงกับคำค้นหา',
        primaryAction: { label: 'ล้างตัวกรอง', onClick: () => {} },
        secondaryAction: { label: 'ตั้งค่าโปรไฟล์', href: '/profile' },
      }),
    );
    expect(noResultsHtml).toContain('data-variant="no-results"');
    expect(noResultsHtml).toContain('ล้างตัวกรอง');
    expect(noResultsHtml).toContain('href="/profile"');
  });

  it('renders ErrorState with retry button and optional transaction warning', () => {
    const html = renderToStaticMarkup(
      React.createElement(ErrorState, {
        title: 'บันทึกคำขอไม่สำเร็จ',
        description: 'ไม่สามารถเชื่อมต่อระบบได้ชั่วคราว',
        onRetry: () => {},
        transactionWarning: 'กรุณาตรวจประวัติรายการล่าสุดก่อนทำรายการซ้ำเพื่อป้องกันการส่งซ้ำ',
        secondaryAction: { label: 'กลับไปหน้าแรก', href: '/dashboard' },
      }),
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('บันทึกคำขอไม่สำเร็จ');
    expect(html).toContain('ลองอีกครั้ง');
    expect(html).toContain('กรุณาตรวจประวัติรายการล่าสุดก่อนทำรายการซ้ำ');
    expect(html).toContain('href="/dashboard"');
  });

  it('renders LoadingSkeleton with aria-busy and SlowLoadNotice without fake progress percentages', () => {
    const skelHtml = renderToStaticMarkup(
      React.createElement(LoadingSkeleton, {
        label: 'กำลังโหลดรายการแบบสอบถาม',
        variant: 'list',
        rows: 3,
      }),
    );
    expect(skelHtml).toContain('role="status"');
    expect(skelHtml).toContain('aria-busy="true"');
    expect(skelHtml).toContain('กำลังโหลดรายการแบบสอบถาม');
    const visibleText = skelHtml.replace(/<[^>]+>/g, ' ');
    expect(visibleText).not.toMatch(/\d+\s*%/);

    const slowHtml = renderToStaticMarkup(
      React.createElement(SlowLoadNotice, {
        delayMs: 0,
        useRouterRefresh: true,
      }),
    );
    expect(slowHtml).toContain('role="status"');
    expect(slowHtml).toContain('กำลังเชื่อมต่อนานกว่าปกติ');
    expect(slowHtml).toContain('โหลดใหม่');
  });

  it('keeps default UI copy production-ready and provides dark-mode & reduced-motion CSS', () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ui/StateBlocks.tsx'),
      'utf8',
    );
    const forbidden = [
      /\bSandbox\b/i,
      /\bMockup\b/i,
      /\bMock\b/i,
      /ทดลอง/,
      /จำลอง/,
      /สมมติ/,
      /UNCONFIGURED/,
    ];
    for (const pattern of forbidden) {
      expect(source).not.toMatch(pattern);
    }

    const css = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/ui/state-blocks.css'),
      'utf8',
    );
    expect(css).toContain("[data-theme='dark']");
    expect(css).toContain('prefers-reduced-motion: reduce');
  });
});
