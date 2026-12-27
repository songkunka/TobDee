import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { useTrialEnv } from './trial-env';

(globalThis as { React?: typeof React }).React = React;

const { fromMock, rpcMock, getUserMock, postLedgerMock, recordAuditMock } = vi.hoisted(() => ({
  fromMock: vi.fn(),
  rpcMock: vi.fn(),
  getUserMock: vi.fn(),
  postLedgerMock: vi.fn(),
  recordAuditMock: vi.fn(),
}));

vi.mock('@/lib/supabase/v1', () => ({
  createSupabaseServerClient: () => ({
    auth: { getUser: getUserMock },
    from: fromMock,
  }),
  createSupabaseAdminClient: () => ({
    from: fromMock,
    rpc: rpcMock,
  }),
}));

vi.mock('@/modules/ledger/service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/ledger/service')>();
  return {
    ...actual,
    postLedgerTransaction: postLedgerMock,
  };
});

vi.mock('@/modules/audit/service', () => ({
  recordAuditLog: recordAuditMock,
}));

import { POST as submitWithdrawal } from '@/app/api/v1/withdrawals/route';
import { computeWalletBalances } from '@/modules/wallet/balances';
import {
  comparePayoutModes,
  evaluateWithdrawalReadiness,
  getWithdrawalStatusMeta,
} from '@/modules/wallet/withdrawals';
import { WalletClient } from '@/components/wallet/WalletClient';
import { WalletHistory } from '@/components/wallet/WalletHistory';

function makeWithdrawalReq(body: unknown, idempotencyKey = 'wd-key-1') {
  return new Request('http://localhost/api/v1/withdrawals', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(body),
  });
}

describe('Wallet & Withdrawals — Readiness gate, 3-bucket balances, duplicate protection, and payout comparison', () => {
  beforeEach(() => {
    useTrialEnv();
    vi.resetAllMocks();
    getUserMock.mockResolvedValue({
      data: { user: { id: '11111111-1111-4111-8111-111111111111' } },
      error: null,
    });
    postLedgerMock.mockResolvedValue('tx-1');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('keeps withdrawals strictly disabled by default and requires liveServices for instant mode', () => {
    const disabled = evaluateWithdrawalReadiness({
      mode: 'disabled',
      liveServices: false,
      accountWritesAllowed: true,
      minWithdrawalSatang: 5000,
      withdrawalFeeSatang: 0,
    });
    expect(disabled.enabled).toBe(false);
    expect(disabled.reasonCode).toBe('withdrawals_disabled');
    expect(disabled.missingRequirements.length).toBeGreaterThan(0);

    const instantNoProvider = evaluateWithdrawalReadiness({
      mode: 'instant',
      liveServices: false,
      accountWritesAllowed: true,
      minWithdrawalSatang: 10000,
      withdrawalFeeSatang: 0,
    });
    expect(instantNoProvider.enabled).toBe(false);
    expect(instantNoProvider.reasonCode).toBe('live_payout_provider_required');

    const batchReady = evaluateWithdrawalReadiness({
      mode: 'batch',
      liveServices: false,
      accountWritesAllowed: true,
      minWithdrawalSatang: 5000,
      withdrawalFeeSatang: 0,
    });
    expect(batchReady.enabled).toBe(true);
    expect(batchReady.mode).toBe('batch');
    expect(batchReady.reasonCode).toBeNull();
  });

  it('blocks POST /api/v1/withdrawals with 503 when withdrawal_payout_mode is disabled', async () => {
    const insertSpy = vi.fn();
    fromMock.mockImplementation((table: string) => ({
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      insert: insertSpy,
      data:
        table === 'system_configs'
          ? [{ key: 'withdrawal_payout_mode', value_json: 'disabled' }]
          : null,
      error: null,
    }));

    const res = await submitWithdrawal(
      makeWithdrawalReq({ amount_satang: 5000, destination_ref: 'PromptPay:0812345678' }),
    );
    expect(res.status).toBe(503);
    expect(insertSpy).not.toHaveBeenCalled();
    expect(postLedgerMock).not.toHaveBeenCalled();
  });

  it('submits REQUESTED (never auto-COMPLETED) in batch mode and blocks concurrent duplicates', async () => {
    let activeWithdrawal: { id: string; status: string } | null = null;
    const insertedRows: Array<Record<string, unknown>> = [];

    fromMock.mockImplementation((table: string) => {
      if (table === 'system_configs') {
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockResolvedValue({
            data: [
              { key: 'withdrawal_payout_mode', value_json: 'batch' },
              { key: 'min_withdrawal_satang', value_json: 5000 },
              { key: 'withdrawal_fee_satang', value_json: 500 },
              { key: 'service_fee_charging_enabled', value_json: false },
            ],
            error: null,
          }),
        };
      }
      if (table === 'withdrawal_requests') {
        const filters: Record<string, unknown> = {};
        const chain = {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn((col: string, val: unknown) => {
            filters[col] = val;
            return chain;
          }),
          in: vi.fn((col: string, val: unknown) => {
            filters[col] = val;
            return chain;
          }),
          limit: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn(async () => {
            if ('idempotency_key' in filters) {
              return { data: null, error: null };
            }
            return { data: activeWithdrawal, error: null };
          }),
          insert: vi.fn((payload: Record<string, unknown>) => {
            insertedRows.push(payload);
            activeWithdrawal = { id: 'wd-101', status: 'REQUESTED' };
            return {
              select: vi.fn().mockReturnThis(),
              single: vi.fn().mockResolvedValue({
                data: {
                  id: 'wd-101',
                  amount_satang: payload.amount_satang,
                  fee_satang: payload.fee_satang,
                  status: 'REQUESTED',
                  created_at: '2026-12-27T10:00:00.000Z',
                },
                error: null,
              }),
            };
          }),
        };
        return chain;
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      };
    });

    // First request succeeds with REQUESTED (never auto-COMPLETED)
    const first = await submitWithdrawal(
      makeWithdrawalReq(
        { amount_satang: 10000, destination_ref: 'PromptPay:0812345678' },
        'wd-idempotency-key-0001',
      ),
    );
    expect(first.status).toBe(201);
    const firstJson = await first.json();
    expect(firstJson.ok).toBe(true);
    expect(firstJson.data.status).toBe('REQUESTED');
    expect(firstJson.data.feeSatang).toBe(0);
    expect(postLedgerMock).toHaveBeenCalledTimes(1);
    expect(postLedgerMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ txType: 'WITHDRAWAL_REQUESTED' }),
    );

    // Second request with different key while first is still REQUESTED -> blocked with 409
    const second = await submitWithdrawal(
      makeWithdrawalReq(
        { amount_satang: 10000, destination_ref: 'PromptPay:0812345678' },
        'wd-idempotency-key-0002',
      ),
    );
    expect(second.status).toBe(409);
    const secondJson = await second.json();
    expect(secondJson.error.details.reason).toBe('active_withdrawal_in_progress');
    expect(insertedRows).toHaveLength(1);
  });

  it('computes 3 distinct wallet buckets: available, pending withdrawal, and held review rewards', async () => {
    const fakeAdmin = {
      rpc: vi.fn().mockResolvedValue({ data: 12500, error: null }),
      from: vi.fn((table: string) => {
        if (table === 'withdrawal_requests') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({
              data: [{ amount_satang: 5000, fee_satang: 0 }],
              error: null,
            }),
          };
        }
        if (table === 'respondent_profiles') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { pseudonym_id: 'pseudo-1' },
              error: null,
            }),
          };
        }
        if (table === 'survey_responses') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({
              data: [
                { id: 'r1', survey_versions: { reward_satang_snapshot: 2000 } },
                { id: 'r2', survey_versions: { reward_satang_snapshot: 1500 } },
              ],
              error: null,
            }),
          };
        }
        throw new Error('Unexpected table ' + table);
      }),
    };

    const res = await computeWalletBalances(fakeAdmin as never, 'user-1');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.balances).toEqual({
        availableSatang: 12500,
        pendingWithdrawalSatang: 5000,
        heldSatang: 3500,
      });
    }
  });

  it('compares manual, batch, and instant payout costs neutrally by volume', () => {
    const cmp = comparePayoutModes({
      monthlyPayoutCount: 200,
      averagePayoutSatang: 10_000, // 100 THB avg
      manualTransferFeeSatang: 500,
      manualOpsCostPerPayoutSatang: 1500,
      batchTransferFeeSatang: 500,
      batchMonthlyFixedSatang: 50_000,
      batchRunsPerMonth: 4,
      batchOpsCostPerRunSatang: 10_000,
      instantApiFeeSatang: 2000,
      instantMonthlyFixedSatang: 100_000,
    });

    expect(cmp.batch.totalMonthlyCostSatang).toBeLessThan(cmp.manual.totalMonthlyCostSatang);
    expect(cmp.batch.totalMonthlyCostSatang).toBeLessThan(cmp.instant.totalMonthlyCostSatang);
    expect(cmp.batch.costPerPayoutSatang).toBe(950);
  });

  it('renders honest wallet UI with 3 balances, real statuses, disabled gate, and zero forbidden copy', () => {
    expect(getWithdrawalStatusMeta('REQUESTED').label).toBe('รอตรวจสอบ');
    expect(getWithdrawalStatusMeta('COMPLETED').label).toBe('โอนสำเร็จ');
    expect(getWithdrawalStatusMeta('FAILED').label).toContain('คืนยอดแล้ว');

    const html = renderToStaticMarkup(
      React.createElement(WalletClient, {
        userId: 'u1',
        availableSatang: 12500,
        pendingWithdrawalSatang: 5000,
        heldSatang: 3500,
        credits: [{ id: 'c1', created_at: '2026-12-26T08:00:00Z', amount_satang: 17500 }],
        withdrawals: [
          {
            id: 'w1',
            created_at: '2026-12-27T08:00:00Z',
            amount_satang: 5000,
            fee_satang: 0,
            status: 'REQUESTED',
          },
          {
            id: 'w2',
            created_at: '2026-12-25T08:00:00Z',
            amount_satang: 3000,
            fee_satang: 0,
            status: 'FAILED',
            failure_reason: 'ชื่อบัญชีปลายทางไม่ตรงกับผู้ยืนยันตัวตน',
          },
        ],
      }),
    );

    expect(html).toContain('ยอดพร้อมถอน');
    expect(html).toContain('ยอดรอโอน');
    expect(html).toContain('ยอดรอตรวจสอบ');
    expect(html).toContain('125.00');
    expect(html).toContain('50.00');
    expect(html).toContain('35.00');
    expect(html).toContain('การส่งคำขอถอนเงินถูกปิดไว้ชั่วคราว');
    expect(html).toContain('รอตรวจสอบ');
    expect(html).toContain('โอนไม่สำเร็จ — คืนยอดแล้ว');
    expect(html).toContain('ชื่อบัญชีปลายทางไม่ตรงกับผู้ยืนยันตัวตน');

    const forbidden = [
      'SIMULATED',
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
      expect(html).not.toContain(word);
    }

    const histHtml = renderToStaticMarkup(
      React.createElement(WalletHistory, {
        credits: [],
        withdrawals: [
          { id: 'w3', created_at: '2026-12-27T08:00:00Z', amount_satang: 5000, fee_satang: 0, status: 'COMPLETED' },
        ],
      }),
    );
    expect(histHtml).toContain('โอนสำเร็จ');
    expect(histHtml).toContain('−฿50.00');
  });
});
