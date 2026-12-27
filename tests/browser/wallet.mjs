// Browser verification for WalletClient & WalletHistory (disabled default gate + enabled mocked API submission).
// Run: node tests/browser/wallet.mjs
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';

const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    loader: 'tsx',
    contents: `
      import './src/components/brand/palette.css';
      import { createRoot } from 'react-dom/client';
      import { WalletClient } from './src/components/wallet/WalletClient';

      const params = new URLSearchParams(location.search);
      const enabled = params.get('enabled') === '1';

      createRoot(document.querySelector('main')).render(
        <WalletClient
          userId="demo-fixture"
          availableSatang={124500}
          pendingWithdrawalSatang={10000}
          heldSatang={4000}
          withdrawalPolicy={{
            enabled,
            mode: enabled ? 'batch' : 'disabled',
            minWithdrawalSatang: 5000,
            withdrawalFeeSatang: 0,
            reasonCode: enabled ? null : 'withdrawals_disabled',
            missingRequirements: enabled ? [] : ['select_payout_mode'],
          }}
          credits={[
            { id: 'c1', created_at: '2026-12-26T08:00:00.000Z', amount_satang: 134500 },
          ]}
          withdrawals={[
            {
              id: 'w-fail',
              created_at: '2026-12-25T08:00:00.000Z',
              amount_satang: 5000,
              fee_satang: 0,
              status: 'FAILED',
              failure_reason: 'เลขบัญชีไม่ถูกต้อง',
            },
          ]}
        />
      );
    `,
  },
  plugins: [
    {
      name: 'test',
      setup(b) {
        b.onResolve({ filter: /^next\/(link|navigation)$/ }, () => ({
          path: 'mock',
          namespace: 'test',
        }));
        b.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
          contents: "export default 'a'; export const useRouter = () => ({})",
        }));
      },
    },
  ],
  external: ['/wallet/*'],
  bundle: true,
  jsx: 'automatic',
  write: false,
  outdir: 'out',
  define: { 'process.env.NODE_ENV': '"production"' },
});

const file = (ext) => bundle.outputFiles.find((f) => f.path.endsWith(ext)).text;
const htmlShell =
  '<!DOCTYPE html><meta charset=utf-8><meta name="viewport" content="width=device-width"><style>*{box-sizing:border-box}' +
  file('.css') +
  '</style><main class="td-work"></main><script>' +
  file('.js') +
  '</script>';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [1440, 375]) {
    // 1) Default disabled mode: button disabled, honest gate notice, 3 balances, failed history visible
    const disabledPage = await browser.newPage({ viewport: { width, height: 900 } });
    let disabledPostCalls = 0;
    await disabledPage.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/wallet') {
        return route.fulfill({ contentType: 'text/html', body: htmlShell });
      }
      if (url.pathname === '/api/v1/withdrawals') {
        disabledPostCalls += 1;
        return route.abort();
      }
      return route.abort();
    });

    await disabledPage.goto('http://localhost/wallet');
    await expect(disabledPage.locator('.wallet-balance')).toContainText('฿1,245.00');
    await expect(disabledPage.locator('.wallet-balance')).toContainText('฿100.00');
    await expect(disabledPage.locator('.wallet-balance')).toContainText('฿40.00');
    await expect(disabledPage.locator('.wallet-balance button')).toBeDisabled();
    await expect(disabledPage.getByText('การส่งคำขอถอนเงินถูกปิดไว้ชั่วคราว')).toBeVisible();
    await expect(disabledPage.getByText('โอนไม่สำเร็จ — คืนยอดแล้ว')).toBeVisible();
    await expect(disabledPage.getByText('เหตุผล: เลขบัญชีไม่ถูกต้อง')).toBeVisible();
    assert.equal(disabledPostCalls, 0);
    await disabledPage.close();

    // 2) Enabled mode (simulated test fixture): submits POST /api/v1/withdrawals with Idempotency-Key -> honest REQUESTED status
    const enabledPage = await browser.newPage({ viewport: { width, height: 900 } });
    const capturedRequests = [];
    await enabledPage.route('**/*', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.pathname === '/wallet') {
        return route.fulfill({ contentType: 'text/html', body: htmlShell });
      }
      if (url.pathname === '/api/v1/withdrawals' && req.method() === 'POST') {
        capturedRequests.push({
          idempotencyKey: req.headers()['idempotency-key'],
          body: req.postDataJSON(),
        });
        return route.fulfill({
          status: 201,
          json: {
            ok: true,
            data: {
              withdrawalId: 'wd-fixture-999',
              amountSatang: 24550,
              feeSatang: 0,
              netPayoutSatang: 24550,
              status: 'REQUESTED',
              createdAt: '2026-12-27T12:00:00.000Z',
            },
          },
        });
      }
      return route.abort();
    });

    await enabledPage.goto('http://localhost/wallet?enabled=1');
    const dialog = enabledPage.getByRole('dialog');
    await enabledPage.locator('.wallet-balance button').click();
    await dialog.locator('.wallet-option').filter({ hasText: 'พร้อมเพย์' }).click();

    await dialog.locator('input').nth(0).fill('0812345678');
    await dialog.locator('input').nth(1).fill('20'); // below 50 THB min
    await dialog.getByRole('button', { name: 'ตรวจสอบรายการ' }).click();
    await expect(dialog.getByRole('alert')).toContainText('ขั้นต่ำ');

    await dialog.locator('input').nth(1).fill('245.50');
    await dialog.getByRole('button', { name: 'ตรวจสอบรายการ' }).click();
    await expect(dialog).toContainText('ยอดสุทธิที่จะได้รับ');
    await expect(dialog).toContainText('฿245.50');

    await dialog.getByRole('button', { name: 'ยืนยันส่งคำขอถอนเงิน' }).click();
    await expect(dialog).toContainText('ส่งคำขอถอนเงินแล้ว');
    await expect(dialog).toContainText('รอตรวจสอบและดำเนินการโอนเงิน');
    await expect(dialog).toContainText('wd-fixture-999');

    await dialog.getByRole('button', { name: 'กลับไปหน้ากระเป๋าเงิน' }).click();
    await expect(enabledPage.locator('.wallet-balance')).toContainText('฿999.50');
    await expect(enabledPage.locator('.wallet-balance')).toContainText('฿345.50');
    await expect(enabledPage.locator('.wallet-balance button')).toBeDisabled();
    await expect(enabledPage.locator('.wallet-history')).toContainText('รอตรวจสอบ');

    assert.equal(capturedRequests.length, 1);
    assert.ok(capturedRequests[0].idempotencyKey && capturedRequests[0].idempotencyKey.length >= 8);
    assert.equal(capturedRequests[0].body.amount_satang, 24550);
    await enabledPage.close();
  }
  console.log('wallet.mjs PASSED (disabled gate, 3 balances, real REQUESTED submission, Idempotency-Key, zero fake success)');
} finally {
  await browser.close();
}
