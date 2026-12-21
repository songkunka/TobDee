import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';

const bundle = await build({
  stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
    import './src/components/brand/palette.css';
    import {createRoot} from 'react-dom/client';
    import {WalletClient} from './src/components/wallet/WalletClient';
    createRoot(document.querySelector('main')).render(
      <WalletClient userId="demo" availableSatang={124500} credits={[]} withdrawals={[]} />
    );
  ` },
  plugins: [{ name: 'test', setup(b) {
    b.onResolve({ filter: /^next\/(link|navigation)$/ }, () => ({path:'mock',namespace:'test'}));
    b.onLoad({ filter: /.*/, namespace:'test' }, () => ({
      contents: "export default 'a'; export const useRouter=()=>({})",
    }));
  }}],
  external: ['/wallet/*'], bundle:true, jsx:'automatic', write:false, outdir:'out',
  define:{ 'process.env.NODE_ENV':'"production"' },
});
const file = ext => bundle.outputFiles.find(f => f.path.endsWith(ext)).text;
const browser = await chromium.launch({channel:'chrome'});
try {
  for (const width of [1440, 375, 320]) {
    const page = await browser.newPage({viewport:{width,height:900}});
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/wallet') return route.fulfill({contentType:'text/html',body:
        '<!DOCTYPE html><meta charset=utf-8><style>*{box-sizing:border-box}' + file('.css') +
        '</style><main class="td-work"></main><script>' + file('.js') + '</script>'});
      return route.abort();
    });
    await page.goto('http://localhost/wallet');
    await expect(page.locator('.wallet-balance')).toHaveCSS('background-color', 'rgb(23, 36, 58)');
    await expect(page.locator('.wallet-history [aria-pressed="true"]')).toHaveCSS('background-color', 'rgb(20, 122, 99)');
    const dialog = page.getByRole('dialog');
    const button = (name) => dialog.getByRole('button', {name, exact:true});
    const withdraw = page.locator('.wallet-balance button');
    const primary = page.locator('.wallet-accounts .wallet-option').first();
    async function addAccount(channel, suffix) {
      await button('เพิ่มช่องทางการรับเงิน').click();
      await dialog.locator('.wallet-option').filter({hasText:channel}).click();
      if (channel === 'บัญชีธนาคาร') await button('กรุงไทย').click();
      await dialog.locator('input').fill(suffix);
      await button('บันทึกเป็นบัญชีหลัก').click();
      await expect(primary).toContainText(suffix);
      await expect(primary).toContainText('บัญชีหลัก');
    }
    await withdraw.click();
    await expect(dialog.locator('.wallet-option')).toHaveCount(0);
    await expect(dialog).not.toContainText('พร้อมเพย์');
    await addAccount('บัญชีธนาคาร','4821');
    await expect(dialog.locator('.wallet-option')).toHaveCount(1);
    await addAccount('พร้อมเพย์','5612');
    await expect(dialog.locator('.wallet-option')).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(withdraw).toBeFocused();
    await page.reload();
    await expect(primary).toContainText('5612');
    await page.locator('.wallet-accounts .wallet-option').last().click();
    await button('ตั้งเป็นบัญชีหลัก').click();
    await expect(primary).toContainText('4821');
    await withdraw.click();
    await dialog.locator('.wallet-option').first().click();
    await dialog.locator('input').fill('2000');
    await button('ตรวจสอบรายการ').click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await dialog.locator('input').fill('245.50');
    await button('ตรวจสอบรายการ').click();
    await button('ยืนยันการถอนเงิน').click();
    await button('กลับกระเป๋าเงิน').click();
    await expect(page.locator('.wallet-balance')).toContainText('฿999.50');
    await page.reload();
    await expect(page.locator('.wallet-balance')).toContainText('฿1,245.00');
    await expect(primary).toContainText('4821');
    await withdraw.click();
    await addAccount('TrueMoney Wallet','3111');
    await page.keyboard.press('Escape');
    await primary.click();
    await button('นำบัญชีออก').click();
    await button('นำบัญชีออก').click();
    await expect(primary).toContainText('4821');
    await page.close();
  }
} finally {
  await browser.close();
}
