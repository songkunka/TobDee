// Run with node tests/browser/respondent-menu.mjs. No credentials or Next server required.
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';

const bundle = await build({
  stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
    import './src/components/brand/palette.css';
    import {createRoot} from 'react-dom/client';
    import {ProfileShell} from './src/components/profile-ui/ProfileShell';
    createRoot(document.querySelector('#root')).render(
      <ProfileShell displayName="ชื่อผู้ตอบแบบสอบถามที่ยาวมาก" userId="test" isBackOffice={false}>
        <p>เนื้อหา</p>
      </ProfileShell>
    );
  ` },
  plugins: [{ name: 'local', setup(b) {
    b.onResolve({filter: /^next[/]image$/}, () => ({path:'image', namespace:'assets'}));
    b.onLoad({filter: /.*/, namespace:'assets'}, () => ({contents:"export default 'img'"}));
    b.onResolve({filter: /^(next\/(link|navigation)|@\/features\/auth\/actions)$/}, () => ({path: 'mock', namespace: 'test'}));
    b.onLoad({filter: /.*/, namespace: 'test'}, () => ({
      contents: `export default 'a';
        export const usePathname=()=>'/dashboard',useSearchParams=()=>new URLSearchParams(),
        logoutAction=()=>{}, useRouter=()=>({});`,
    }));
  }}],
  bundle: true, jsx: 'automatic', write: false, outdir: 'out', external: ['/brand/*'],
  define: { 'process.env.NODE_ENV': '"production"' },
});
const file = ext => bundle.outputFiles.find(f => f.path.endsWith(ext)).text;
const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage();
  await page.setContent('<!DOCTYPE html><html lang="th"><meta charset="utf-8"><style>' +
    '*{box-sizing:border-box} body{margin:0} .truncate{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    file('.css') + '</style><div id="root"></div><script>' + file('.js') + '</script>');
  for (const width of [1440, 920, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const desktop = width > 896;
    const active = page.locator('.td-nav a[aria-current="page"]').first();
    await expect(active).toHaveCSS('background-color', 'rgb(20, 122, 99)');
    await expect(active).toHaveCSS('color', 'rgb(255, 255, 255)');
    if (desktop) await expect(page.locator('.td-nav')).toHaveCSS('background-color', 'rgb(23, 36, 58)');
    const menu = page.locator(desktop ? '.td-profile-menu' : '.td-nav details.td-small');
    const toggle = menu.locator('summary');
    const links = menu.locator('.td-secondary');
    await expect(links).toBeHidden();
    await toggle.click();
    await expect(links).toBeVisible();
    for (const route of ['profile', 'privacy-settings', 'kyc']) {
      await expect(links.locator('a[href="/' + route + '?from=%2Fdashboard"]')).toBeVisible();
    }
    await expect(links.getByRole('button', { name: 'ออกจากระบบ' })).toBeVisible();
    if (desktop) {
      expect((await toggle.boundingBox()).y).toBeGreaterThan(800);
      expect((await links.boundingBox()).y).toBeLessThan((await toggle.boundingBox()).y);
      await page.locator('h1').click();
      await expect(links).toBeHidden();
      await toggle.press('Enter');
    }
    await page.keyboard.press('Escape');
    await expect(links).toBeHidden();
    await expect(toggle).toBeFocused();
  }
} finally {
  await browser.close();
}
