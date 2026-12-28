import { expect, test } from '@playwright/test';

test.describe('Phase 0-1 SSR, Responsive & Route Protection', () => {
  test.describe('Landing page without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('shows respondent and collector paths with production-ready copy', async ({ page }) => {
      await page.goto('/');
      await expect(page).toHaveTitle(/TobDee/);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('ตอบแบบสอบถาม');
      await expect(page.getByRole('link', { name: /ตอบดี.*TobDee.*หน้าแรก/ })).toBeVisible();
      await expect(page.getByText(/Sandbox|Mockup|ช่วงทดลอง|ไม่มีการจ่ายหรือถอนเงินจริง/i)).toHaveCount(0);

      const respond = page.getByRole('link', { name: 'ตอบแบบสอบถาม', exact: true });
      await expect(respond).toBeVisible();
      await expect(respond).toHaveAttribute('href', '/login?next=/surveys');
      const collect = page.getByRole('link', { name: 'เก็บข้อมูล', exact: true });
      await expect(collect).toHaveAttribute('href', '/login?next=/my-surveys/create');
      await expect(page.getByRole('link', { name: 'สร้างโครงการ' })).toHaveAttribute('href', '/login?next=/my-surveys/create');
      await collect.click();
      await expect(page).toHaveURL(/login[?]next=\/my-surveys\/create/);
      await page.getByRole('link', { name: 'สมัครสมาชิก', exact: true }).click();
      await expect(page).toHaveURL(/register[?]next=%2Fmy-surveys%2Fcreate/);
    });
  });

  test('has no horizontal overflow on landing, login, and register pages', async ({ page }) => {
    for (const path of ['/', '/login', '/register', '/terms', '/privacy']) {
      await page.goto(path);
      if (path === '/register') await expect(page).toHaveURL(/register$/);
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasOverflow, `Horizontal overflow detected on ${path}`).toBe(false);
    }
  });

  test('redirects unauthenticated requests from protected routes to /login', async ({ request }) => {
    for (const protectedPath of [
      '/dashboard',
      '/surveys',
      '/my-surveys/create',
      '/respondent',
      '/respondent/profile',
      '/researcher',
      '/admin',
    ]) {
      const response = await request.get(protectedPath, { maxRedirects: 0 });
      expect([302, 307]).toContain(response.status());
      const location = response.headers()['location'] ?? '';
      expect(location).toMatch(new RegExp(`/login\\?next=${encodeURIComponent(protectedPath)}(?:&|$)`));
    }
  });

  test('health endpoint returns minimal ok status and /api/me blocks unauthenticated access', async ({
    request,
  }) => {
    const healthRes = await request.get('/api/health');
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson).toEqual({ ok: true, status: 'ok', service: 'tobdee' });
    expect(healthJson).not.toHaveProperty('providers');

    const meRes = await request.get('/api/me');
    expect([401, 503]).toContain(meRes.status());
  });
});
