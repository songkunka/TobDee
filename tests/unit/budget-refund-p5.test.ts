import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

(globalThis as { React?: typeof React }).React = React;

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('@/components/brand/DeeDee', () => ({
  DeeDee: () => React.createElement('span', { 'data-testid': 'deedee' }),
}));

import { apiRequest } from '@/lib/api/client';
import {
  calculateProjectPricingBreakdown,
  compareFeeModels,
  DEFAULT_SERVICE_FEE_POLICY,
  DEFAULT_SYSTEM_CONFIGS,
} from '@/modules/config/pricing';
import ProjectSettingsLoading from '@/app/(app)/my-surveys/[id]/settings/loading';
import ProjectSettingsError from '@/app/(app)/my-surveys/[id]/settings/error';
import { CollectorBillingClient } from '@/components/surveys/CollectorBillingClient';
import { WalletClient } from '@/components/wallet/WalletClient';
import RefundPage from '@/app/(public)/refund/page';
import { PolicyPage } from '@/components/layout/PolicyPage';

vi.mock('@/features/auth/service', () => ({
  getAuthenticatedContext: vi.fn().mockResolvedValue(null),
  resolvePostAuthRoute: vi.fn().mockResolvedValue('/'),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Prompt 5 — Budget reliability, service fee architecture, and refund alignment', () => {
  it('aborts hung requests with ERR_TIMEOUT when timeoutMs is exceeded', async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );

    const pending = apiRequest('/api/v1/my-surveys/test/publish', {
      timeoutMs: 5000,
    });
    await vi.advanceTimersByTimeAsync(5000);
    const result = await pending;

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('ERR_TIMEOUT');
      expect(result.error.messageKey).toBe('errors.timeout');
    }
  });

  it('defaults service fee charging to disabled (0 satang) until operator decides rates', () => {
    expect(DEFAULT_SYSTEM_CONFIGS.service_fee_charging_enabled).toBe(false);
    expect(DEFAULT_SERVICE_FEE_POLICY.chargingEnabled).toBe(false);

    const breakdown = calculateProjectPricingBreakdown({
      respondentRewardSatang: 2000,
      quotaTarget: 100,
      policy: {
        chargingEnabled: false,
        collectorFeeMode: 'percentage',
        platformFeeBps: 1500,
        withdrawalFeeSatang: 500,
      },
    });

    expect(breakdown.chargingEnabled).toBe(false);
    expect(breakdown.totalRespondentRewardSatang).toBe(200_000);
    expect(breakdown.platformFeeBps).toBe(0);
    expect(breakdown.platformFeePerResponseSatang).toBe(0);
    expect(breakdown.totalPlatformFeeSatang).toBe(0);
    expect(breakdown.collectorNetTotalSatang).toBe(200_000);
    expect(breakdown.respondentNetPerResponseSatang).toBe(2000);
    expect(breakdown.withdrawalFeeSatang).toBe(0);
  });

  it('separates respondent reward from collector service fee and applies VAT only on service fee', () => {
    const breakdown = calculateProjectPricingBreakdown({
      respondentRewardSatang: 2000, // 20.00 THB
      quotaTarget: 100,
      policy: {
        chargingEnabled: true,
        collectorFeeMode: 'percentage',
        platformFeeBps: 1500, // 15% = 3.00 THB/resp -> 300.00 THB total
        paymentProcessingFeeBps: 0,
        paymentProcessingFeeFlatSatang: 0,
        vatBps: 700, // 7% on 300.00 THB service fee = 21.00 THB (2100 satang)
        withdrawalFeeSatang: 0,
      },
    });

    expect(breakdown.totalRespondentRewardSatang).toBe(200_000);
    expect(breakdown.platformFeePerResponseSatang).toBe(300);
    expect(breakdown.totalPlatformFeeSatang).toBe(30_000);
    expect(breakdown.vatOnServiceFeeSatang).toBe(2_100);
    expect(breakdown.collectorNetTotalSatang).toBe(232_100);
    expect(breakdown.respondentNetPerResponseSatang).toBe(2000);
  });

  it('compares collector separate fee vs withdrawal fee vs reward deduction accurately', () => {
    const cmp = compareFeeModels({
      respondentRewardSatang: 2000,
      quotaTarget: 100,
      collectorServiceFeeBps: 1500,
      withdrawalFeeSatang: 1000,
      withdrawalsPerCohort: 20,
      rewardDeductionBps: 1500,
      topupGatewayFeeBps: 120,
      topupGatewayFlatSatang: 0,
      payoutCostPerTransferSatang: 500,
    });

    // Collector separate fee preserves 100% of respondent reward
    expect(cmp.collectorSeparateFee.respondentEffectiveKeepPct).toBe(100);
    expect(cmp.collectorSeparateFee.respondentNetPerResponseSatang).toBe(2000);
    expect(cmp.collectorSeparateFee.collectorTotalSatang).toBe(230_000);
    expect(cmp.collectorSeparateFee.platformNetContributionSatang).toBeGreaterThan(
      cmp.respondentWithdrawalFee.platformNetContributionSatang,
    );

    // Withdrawal fee & reward deduction both erode respondent net payout
    expect(cmp.respondentWithdrawalFee.respondentEffectiveKeepPct).toBe(90);
    expect(cmp.rewardDeduction.respondentEffectiveKeepPct).toBe(85);
  });

  it('renders route-level settings loading skeleton and error recovery with retry', () => {
    const loadingHtml = renderToStaticMarkup(React.createElement(ProjectSettingsLoading));
    expect(loadingHtml).toContain('aria-busy="true"');
    expect(loadingHtml).toContain('กำลังโหลดหน้าตั้งค่าและงบประมาณโครงการ');

    const errorHtml = renderToStaticMarkup(
      React.createElement(ProjectSettingsError, {
        error: new Error('network'),
        reset: vi.fn(),
      }),
    );
    expect(errorHtml).toContain('โหลดหน้าตั้งค่าและงบประมาณไม่สำเร็จ');
    expect(errorHtml).toContain('ลองโหลดใหม่');
    expect(errorHtml).toContain('กลับไปแบบสอบถามของฉัน');
  });

  it('displays separated reward and service fee breakdown in CollectorBillingClient', () => {
    const html = renderToStaticMarkup(
      React.createElement(CollectorBillingClient, {
        projects: [
          {
            id: 'p1',
            title: 'แบบสอบถามพฤติกรรมผู้บริโภค',
            status: 'DRAFT',
            availableSatang: 0,
            reservedSatang: 0,
            rewardSatang: 2000,
            feeSatang: 0,
            feeBps: 0,
            totalPerResponseSatang: 2000,
            quotaTarget: 50,
            requiredSatang: 100_000,
          },
        ],
      }),
    );

    expect(html).toContain('แยกงบรางวัลและค่าบริการชัดเจน');
    expect(html).toContain('รางวัล');
    expect(html).toContain('ค่าบริการ');
    expect(html).toContain('1,000.00');
  });

  it('renders WalletClient with configurable withdrawalFeeSatang without hardcoded mismatch', () => {
    const html = renderToStaticMarkup(
      React.createElement(WalletClient, {
        userId: 'u1',
        availableSatang: 5000,
        withdrawalFeeSatang: 0,
        credits: [],
        withdrawals: [],
      }),
    );
    expect(html).toContain('ยอดพร้อมถอน');
    expect(html).toContain('50.00');
  });

  it('renders /refund aligned with real platform flows and without forbidden prototype/sandbox copy', async () => {
    const pageElement = RefundPage();
    const resolvedPolicy = await PolicyPage(
      pageElement.props as Parameters<typeof PolicyPage>[0],
    );
    const html = renderToStaticMarkup(resolvedPolicy);

    expect(html).toContain('นโยบายการคืนเงิน');
    expect(html).toContain('โครงสร้างงบประมาณและค่าบริการ');
    expect(html).toContain('การกันงบ การปิดโครงการ และยอดคงเหลือ');
    expect(html).toContain('การชำระซ้ำ รายการล้มเหลว และข้อพิพาท');
    expect(html).toContain('ไม่จำกัดหรือตัดสิทธิของผู้ใช้งาน');

    const forbidden = [
      'Sandbox',
      'Mock',
      'Mockup',
      'ทดลอง',
      'จำลอง',
      'สมมติ',
      'UNCONFIGURED',
    ];
    for (const word of forbidden) {
      expect(html).not.toContain(word);
    }
  });
});
