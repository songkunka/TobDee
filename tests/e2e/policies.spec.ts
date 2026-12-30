import { test, expect } from '@playwright/test';

test('policy pages are public and linked without tracking', async ({ page, context }) => {
  const hosts = new Set<string>();
  page.on('request', request => hosts.add(new URL(request.url()).hostname));
  for (const path of ['/terms', '/privacy', '/ethics', '/cookies', '/refund']) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('article')).toBeVisible();
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('footer nav a')).toHaveCount(5);
    await expect(page.locator('img:not([alt]), iframe, embed, object')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect([...hosts]).toEqual(['127.0.0.1']);
  expect(await context.cookies()).toEqual([]);
});

test('email registration requires explicit choices and social login links directly without Apple', async ({ page }) => {
  await page.goto('/register');
  const checks = page.getByRole('checkbox');
  await expect(checks).toHaveCount(2);
  for (const box of await checks.all()) {
    await expect(box).not.toBeChecked();
    await expect(box).toHaveJSProperty('required', true);
    await box.focus();
    await page.keyboard.press('Space');
    await expect(box).toBeChecked();
  }
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'เข้าสู่ระบบด้วย Facebook' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'เข้าสู่ระบบด้วย Apple' })).toHaveCount(0);
  await expect(checks).toHaveCount(0);
});
