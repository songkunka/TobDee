import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

(globalThis as { React?: typeof React }).React = React;

vi.mock('@/features/auth/service', () => ({
  getAuthenticatedContext: vi.fn().mockResolvedValue(null),
  resolvePostAuthRoute: vi.fn().mockResolvedValue('/'),
}));

import { getLegalOperatorInfo } from '@/lib/legal';
import { PolicyPage } from '@/components/layout/PolicyPage';
import TermsPage from '@/app/(public)/terms/page';
import PrivacyPage from '@/app/(public)/privacy/page';
import CookiesPage from '@/app/(public)/cookies/page';

async function renderPolicy(pageFn: () => React.ReactElement) {
  const el = pageFn();
  const resolved = await PolicyPage(
    el.props as Parameters<typeof PolicyPage>[0],
  );
  return renderToStaticMarkup(resolved);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Legal & Privacy Policies — Ground-truth system alignment', () => {
  it('never fabricates unconfirmed operator name or support email when env vars are unset', () => {
    const empty = getLegalOperatorInfo({});
    expect(empty.serviceName).toBe('ตอบดี (TobDee)');
    expect(empty.operatorName).toBeNull();
    expect(empty.supportEmail).toBeNull();
    expect(empty.supportContactUrl).toBeNull();

    const configured = getLegalOperatorInfo({
      NEXT_PUBLIC_OPERATOR_NAME: 'บริษัท ตัวอย่าง จำกัด',
      NEXT_PUBLIC_SUPPORT_EMAIL: 'support@example.com',
      NEXT_PUBLIC_SUPPORT_CONTACT_URL: 'https://example.com/contact',
    });
    expect(configured.operatorName).toBe('บริษัท ตัวอย่าง จำกัด');
    expect(configured.supportEmail).toBe('support@example.com');
    expect(configured.supportContactUrl).toBe('https://example.com/contact');

    const unsafeUrl = getLegalOperatorInfo({
      NEXT_PUBLIC_SUPPORT_CONTACT_URL: 'javascript:alert(1)',
    });
    expect(unsafeUrl.supportContactUrl).toBeNull();
  });

  it('renders /terms with 72h appeal flow, contextual /refund link, and out-of-account recovery', async () => {
    const html = await renderPolicy(TermsPage);
    expect(html).toContain('การอุทธรณ์ผลพิจารณาคำตอบ');
    expect(html).toContain('72 ชั่วโมง');
    expect(html).toContain('/history');
    expect(html).toContain('/refund');
    expect(html).toContain('/forgot-password');
    expect(html).toContain('ไม่ตัดสิทธิตามกฎหมายไทย');
  });

  it('renders /privacy with Google & Facebook OAuth, real processors, 3-tier erasure, and backup honesty', async () => {
    const html = await renderPolicy(PrivacyPage);
    expect(html).toContain('Google');
    expect(html).toContain('Facebook');
    expect(html).toContain('Netlify');
    expect(html).toContain('Supabase');
    expect(html).toContain('Pre-Erasure Gate');
    expect(html).toContain('identity_vault');
    expect(html).toContain('Append-Only');
    expect(html).toContain('/forgot-password');
    expect(html).toContain('/refund');
    expect(html).toContain('/privacy-settings');
  });

  it('renders /cookies with both Google and Facebook external auth disclosure and zero forbidden copy', async () => {
    const html = await renderPolicy(CookiesPage);
    expect(html).toContain('Google');
    expect(html).toContain('Facebook');

    const allHtml = [
      html,
      await renderPolicy(TermsPage),
      await renderPolicy(PrivacyPage),
    ].join('\n');

    const forbidden = [
      'Sandbox',
      'Mock',
      'Mockup',
      'ทดลอง',
      'จำลอง',
      'สมมติ',
      'ยังไม่เปิดให้บริการ',
      'UNCONFIGURED',
    ];
    for (const word of forbidden) {
      expect(allHtml).not.toContain(word);
    }
  });
});
