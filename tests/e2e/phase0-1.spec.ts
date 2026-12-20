import { expect, test } from '@playwright/test';

test.describe('Phase 0-1 SSR, Responsive & Route Protection', () => {
  test.describe('Landing page without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('shows respondent and collector paths and explains trial limits', async ({ page }) => {
      await page.goto('/');
      await expect(page).toHaveTitle(/ตอบดี.*TobDee/);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('ตอบแบบสอบถาม');
      await expect(page.getByRole('link', { name: 'หน้าแรก ตอบดี TobDee' })).toBeVisible();
      await expect(page.getByText(/ไม่มีการจ่ายหรือถอนเงินจริง/)).toBeVisible();
      await expect(page.getByText(/ยังไม่ได้เปิดให้ยืนยันตัวตนด้วยบัตรประชาชน/)).toBeVisible();

      const respond = page.getByRole('link', { name: 'ตอบแบบสอบถาม', exact: true });
      await expect(respond).toBeVisible();
      await expect(respond).toHaveAttribute('href', '/login?next=/surveys');
      const collect = page.getByRole('link', { name: 'เก็บข้อมูล', exact: true });
      await expect(collect).toHaveAttribute('href', '/login?next=/my-surveys/create');
      await expect(page.getByRole('link', { name: 'สร้างโครงการ' })).toHaveAttribute('href', '/login?next=/my-surveys/create');
      await collect.click();
      await expect(page).toHaveURL(/login[?]next=\/my-surveys\/create/);
      await page.getByRole('link', { name: 'สมัครสมาชิก', exact: true }).click();
      await expect(page).toHaveURL(/login[?]mode=register&next=%2Fmy-surveys%2Fcreate/);
    });
  });

  test('has no horizontal overflow on landing, login, and register pages', async ({ page }) => {
    for (const path of ['/', '/login', '/register', '/terms', '/privacy']) {
      await page.goto(path);
      if (path === '/register') await expect(page).toHaveURL(/login[?]mode=register/);
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasOverflow, `Horizontal overflow detected on ${path}`).toBe(false);
    }
  });

  test('redirects unauthenticated requests from protected routes to /login', async ({ page }) => {
    for (const protectedPath of [
      '/dashboard',
      '/surveys',
      '/my-surveys/create',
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
