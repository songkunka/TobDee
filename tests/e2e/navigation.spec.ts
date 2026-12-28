import { expect, test } from '@playwright/test';

test('public navigation and registration work without a second document', async ({ page }) => {
  const documents: string[] = [];
  page.on('request', request => {
    if (request.resourceType() === 'document') documents.push(request.url());
  });
  await page.goto('/register');
  await expect(page.getByLabel('ชื่อที่แสดง', { exact: false })).toBeVisible();
  expect(documents).toHaveLength(1);
  await page.goto('/');
  for (const id of ['showcase', 'collect', 'faq']) {
    await expect(page.locator(`nav a[href="#${id}"]`)).toBeVisible();
    await expect(page.locator('#' + id)).toHaveCount(1);
  }
  await page.locator('footer a[href="/terms"]').click();
  await expect(page.locator('article')).toBeVisible();
  expect(documents).toHaveLength(2);
});

test('email login has visible labels, keyboard focus and validation', async ({ page }) => {
  await page.goto('/login');
  const option = page.getByRole('button', { name: 'เข้าสู่ระบบด้วยอีเมล' });
  await option.focus();
  await page.keyboard.press('Enter');
  const email = page.getByLabel('อีเมลที่ใช้สมัคร');
  await expect(email).toBeFocused();
  await expect(email).toHaveCSS('outline-style', 'solid');
  await email.fill('invalid');
  await page.keyboard.press('Tab');
  const forgotLink = page.getByRole('link', { name: 'ลืมรหัสผ่าน?' });
  await expect(forgotLink).toBeFocused();
  await page.keyboard.press('Tab');
  const password = page.getByLabel('รหัสผ่าน');
  await expect(password).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#login-email-error')).toBeVisible();
  await page.goto('/login?reason=supabase_not_configured');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('ไม่สามารถเชื่อมต่อระบบบัญชีได้ในขณะนี้');
});

test('TD logos load on public and auth pages', async ({ page }) => {
  for (const path of ['/', '/login', '/register', '/terms']) {
    await page.goto(path);
    const variant = path === '/login' || path === '/register' ? 'stacked' : 'primary';
    const logos = page.locator(`img[src="/brand/td-${variant}.svg"]:visible`);
    await expect(logos.first()).toBeVisible();
    for (const logo of await logos.all()) {
      await logo.scrollIntoViewIfNeeded();
      await expect(logo).toHaveAttribute('alt', 'ตอบดี (TobDee)');
      await expect.poll(() => logo.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('TD tab and touch icons persist after reload', async ({ page }) => {
  await page.goto('/');
  for (const size of [16, 32, 48, 180, 192, 512]) {
    const icon = page.locator(`link[rel*="icon"][sizes="${size}x${size}"]`);
    await expect(icon).toHaveCount(1);
    const response = await page.request.get((await icon.getAttribute('href'))!);
    expect(response.ok()).toBeTruthy();
    expect((await response.body()).readUInt32BE(16)).toBe(size);
  }
  await page.reload();
  await expect(page.locator('link[rel="icon"][sizes="any"]')).toHaveAttribute('href', '/brand/td-icon.svg');
});
