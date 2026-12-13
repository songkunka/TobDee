import { expect, test } from '@playwright/test';

test.describe('Phase 0-1 SSR, Responsive & Route Protection', () => {
  test('renders landing page SSR without JavaScript enabled', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();

    await page.goto('/');
    await expect(page.locator('h1')).toContainText('โชว์ให้โลกได้เห็น');
    await expect(page.getByRole('link', { name: 'หน้าแรก fastwork' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'เริ่มเลย' }).first()).toBeVisible();

    await context.close();
  });

  test('has no horizontal overflow on landing, login, and register pages', async ({ page }) => {
    for (const path of ['/', '/login', '/register', '/terms', '/privacy']) {
      await page.goto(path);
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasOverflow, `Horizontal overflow detected on ${path}`).toBe(false);
    }
  });

  test('redirects unauthenticated requests from protected routes to /login', async ({ page }) => {
    for (const protectedPath of [
      '/choose-role',
      '/respondent',
      '/respondent/profile',
      '/researcher',
      '/admin',
    ]) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(protectedPath)}`));
    }
  });

  test('health endpoint returns truthful status and /api/me blocks unauthenticated access', async ({
    request,
  }) => {
    const healthRes = await request.get('/api/health');
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.ok).toBe(true);
    expect(healthJson.providers.identity).toBe('not_configured');

    const meRes = await request.get('/api/me');
    expect([401, 503]).toContain(meRes.status());
  });
});
