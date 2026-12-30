import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

(globalThis as { React?: typeof React }).React = React;

vi.mock('@/features/auth/service', () => ({
  getAuthenticatedContext: vi.fn().mockResolvedValue(null),
  resolvePostAuthRoute: vi.fn().mockResolvedValue('/'),
}));

import {
  getLegalOperatorInfo,
  noticeUpdatedDateTh,
  noticeVersion,
} from '@/lib/legal';
import { PolicyPage } from '@/components/layout/PolicyPage';
import { PolicyLinks } from '@/components/layout/PolicyLinks';
import sitemap from '@/app/sitemap';
import TermsPage from '@/app/(public)/terms/page';
import PrivacyPage from '@/app/(public)/privacy/page';
import CookiesPage from '@/app/(public)/cookies/page';
import RefundPage from '@/app/(public)/refund/page';
import EthicsPage from '@/app/(public)/ethics/page';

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

describe('Legal & Privacy Policies v2.0 — Thai statutory alignment', () => {
  it('exposes v2.0 version metadata and never fabricates operator info when env vars are unset', () => {
    expect(noticeVersion).toBe('v2.0');
    expect(noticeUpdatedDateTh).toBe('30 ธันวาคม 2569');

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

  it('includes all 5 legal routes in PolicyLinks and sitemap', () => {
    const linksHtml = renderToStaticMarkup(React.createElement(PolicyLinks));
    for (const href of ['/terms', '/privacy', '/ethics', '/refund', '/cookies']) {
      expect(linksHtml).toContain(`href="${href}"`);
    }

    const urls = sitemap().map((entry) => entry.url);
    expect(urls.some((url) => url.endsWith('/terms'))).toBe(true);
    expect(urls.some((url) => url.endsWith('/privacy'))).toBe(true);
    expect(urls.some((url) => url.endsWith('/ethics'))).toBe(true);
    expect(urls.some((url) => url.endsWith('/refund'))).toBe(true);
    expect(urls.some((url) => url.endsWith('/cookies'))).toBe(true);
  });

  it('renders /terms v2.0 with minimum age 20, independent status, tax duty, 48h/72h review-appeal, notice/takedown, and non-waiver', async () => {
    const html = await renderPolicy(TermsPage);
    expect(html).toContain('v2.0');
    expect(html).toContain('20 ปีบริบูรณ์');
    expect(html).toContain('มาตรา 19');
    expect(html).toContain('ผู้เข้าร่วมอิสระ');
    expect(html).toContain('ประมวลรัษฎากร');
    expect(html).toContain('48 ชั่วโมง');
    expect(html).toContain('การอุทธรณ์ผลพิจารณาคำตอบ');
    expect(html).toContain('72 ชั่วโมง');
    expect(html).toContain('/history');
    expect(html).toContain('/ethics');
    expect(html).toContain('/refund');
    expect(html).toContain('/forgot-password');
    expect(html).toContain('คอมพิวเตอร์');
    expect(html).toContain('ธุรกรรมทางอิเล็กทรอนิกส์');
    expect(html).toContain('ไม่ตัดสิทธิตามกฎหมายไทย');
  });

  it('renders /privacy v2.0 with PDPA bases, minimum age 20, OAuth, processors, cross-border, 72h breach, 3-tier erasure, and rights', async () => {
    const html = await renderPolicy(PrivacyPage);
    expect(html).toContain('v2.0');
    expect(html).toContain('20 ปีบริบูรณ์');
    expect(html).toContain('Google');
    expect(html).toContain('Facebook');
    expect(html).toContain('Netlify');
    expect(html).toContain('Supabase');
    expect(html).toContain('ethics-docs');
    expect(html).toContain('มาตรา 24(3)');
    expect(html).toContain('มาตรา 26');
    expect(html).toContain('มาตรา 28');
    expect(html).toContain('72 ชั่วโมง');
    expect(html).toContain('90 วัน');
    expect(html).toContain('5–10 ปี');
    expect(html).toContain('Pre-Erasure Gate');
    expect(html).toContain('identity_vault');
    expect(html).toContain('Append-Only');
    expect(html).toContain('มาตรา 73');
    expect(html).toContain('/forgot-password');
    expect(html).toContain('/refund');
    expect(html).toContain('/ethics');
    expect(html).toContain('/privacy-settings');
  });

  it('renders /cookies v2.0 with sb-* auth cookies, sessionStorage, localStorage theme preference, Google/Facebook OAuth, and no ad trackers', async () => {
    const html = await renderPolicy(CookiesPage);
    expect(html).toContain('v2.0');
    expect(html).toContain('sb-…');
    expect(html).toContain('sessionStorage');
    expect(html).toContain('localStorage');
    expect(html).toContain('tobdee:theme');
    expect(html).toContain('Google');
    expect(html).toContain('Facebook');
    expect(html).toContain('ไม่ได้ติดตั้งคุกกี้โฆษณา');
    expect(html).toContain('/ethics');
  });

  it('renders /refund v2.0 with separated project balances, 48h/72h release, Idempotency-Key, withdrawal transparency, and statutory non-waiver', async () => {
    const html = await renderPolicy(RefundPage);
    expect(html).toContain('v2.0');
    expect(html).toContain('โครงสร้างงบประมาณและค่าบริการ');
    expect(html).toContain('การกันงบ การปิดโครงการ และยอดคงเหลือ');
    expect(html).toContain('project_available');
    expect(html).toContain('project_reserved');
    expect(html).toContain('REWARD_SETTLED');
    expect(html).toContain('REJECTED_FINAL');
    expect(html).toContain('48 ชั่วโมง');
    expect(html).toContain('72 ชั่วโมง');
    expect(html).toContain('Idempotency-Key');
    expect(html).toContain('การชำระซ้ำ รายการล้มเหลว และข้อพิพาท');
    expect(html).toContain('ไม่จำกัดหรือตัดสิทธิของผู้ใช้งาน');
    expect(html).toContain('/ethics');
  });

  it('renders /ethics v2.0 with human research ethics, minimum age 20, PDPA s.26 sensitive data, EC/IRB, AI advisory disclaimer, and n < 5 rule', async () => {
    const html = await renderPolicy(EthicsPage);
    expect(html).toContain('v2.0');
    expect(html).toContain('จริยธรรมการวิจัยและการคุ้มครองผู้ตอบแบบสอบถาม');
    expect(html).toContain('20 ปีบริบูรณ์');
    expect(html).toContain('Belmont Report');
    expect(html).toContain('วช.');
    expect(html).toContain('Informed Consent');
    expect(html).toContain('มาตรา 26');
    expect(html).toContain('EC/IRB');
    expect(html).toContain('ethics-docs');
    expect(html).toContain('Advisory Only');
    expect(html).toContain('Project-Scoped Pseudonym');
    expect(html).toContain('n &lt; 5');
    expect(html).toContain('OTP');
    expect(html).toContain('48 ชั่วโมง');
    expect(html).toContain('72 ชั่วโมง');
  });

  it('contains zero forbidden production-copy words and zero legacy 18-year age text across all 5 legal pages', async () => {
    const allHtml = (
      await Promise.all([
        renderPolicy(TermsPage),
        renderPolicy(PrivacyPage),
        renderPolicy(CookiesPage),
        renderPolicy(RefundPage),
        renderPolicy(EthicsPage),
      ])
    ).join('\n');

    const forbidden = [
      'Sandbox',
      'Mock',
      'Mockup',
      'ทดลอง',
      'ช่วงทดลอง',
      'โหมดทดลอง',
      'ฉบับทดลอง',
      'ยอดทดลอง',
      'จำลอง',
      'สมมติ',
      'ไม่มีการจ่ายเงินจริง',
      'ยังไม่เปิดให้บริการ',
      'UNCONFIGURED',
      'โปรเจกต์จบ',
      'โปรเจกต์นักศึกษา',
      '18 ปี',
      '18+',
    ];

    for (const word of forbidden) {
      expect(allHtml).not.toContain(word);
    }
  });
});
