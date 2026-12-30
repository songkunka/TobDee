import { expect, test, type APIRequestContext } from '@playwright/test';

async function resolveAllowedOrigin(
  request: APIRequestContext,
  baseURL?: string,
): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL?.trim()) {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL.trim()).origin;
  }
  const probe = await request.get('/dashboard', { maxRedirects: 0 });
  const loc = probe.headers()['location'];
  if (loc) {
    try {
      return new URL(loc).origin;
    } catch {
      // fall through
    }
  }
  return baseURL || 'http://localhost:3000';
}

test.describe('Boundary Cases & Pre-Release Safety Gates', () => {
  test('renders branded 404 page for unknown routes', async ({ page }) => {
    const response = await page.goto('/this-route-does-not-exist-404-check');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('404');
    await expect(page.getByRole('link', { name: 'กลับหน้าแรก' })).toHaveAttribute('href', '/');
  });

  test('serves robots.txt and sitemap.xml with expected indexing boundaries', async ({ request }) => {
    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain('Disallow: /api/');
    expect(robotsText).toContain('Disallow: /admin');
    expect(robotsText).toContain('Disallow: /login');
    expect(robotsText).toContain('Sitemap:');

    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    for (const path of ['/terms', '/privacy', '/refund', '/cookies']) {
      expect(sitemapXml).toContain(path);
    }
  });

  test('keeps identity/ThaID and withdrawal gates strictly closed (503) without live config', async ({
    request,
    baseURL,
  }) => {
    const allowedOrigin = await resolveAllowedOrigin(request, baseURL);
    const headers = {
      'content-type': 'application/json',
      origin: allowedOrigin,
    };

    const callbackRes = await request.get('/api/v1/identity/callback');
    expect(callbackRes.status()).toBe(503);
    const callbackJson = await callbackRes.json();
    expect(callbackJson.ok).toBe(false);
    expect(callbackJson.error?.details?.reason).toBe('identity_verification_disabled');

    const sessionRes = await request.post('/api/v1/identity/sessions', {
      headers,
      data: {},
    });
    expect(sessionRes.status()).toBe(503);
    const sessionJson = await sessionRes.json();
    expect(sessionJson.ok).toBe(false);
    expect(sessionJson.error?.details?.reason).toBe('identity_verification_disabled');

    const diditWebhookRes = await request.post('/api/v1/identity/webhooks/didit', {
      headers: { 'content-type': 'application/json' },
      data: {},
    });
    expect(diditWebhookRes.status()).toBe(503);
    const diditWebhookJson = await diditWebhookRes.json();
    expect(diditWebhookJson.ok).toBe(false);
    expect(diditWebhookJson.error?.details?.reason).toBe('identity_verification_disabled');

    const iappVerifyRes = await request.post('/api/v1/identity/iapp/verify', {
      headers,
      data: {},
    });
    expect(iappVerifyRes.status()).toBe(503);
    const iappVerifyJson = await iappVerifyRes.json();
    expect(iappVerifyJson.ok).toBe(false);
    expect(iappVerifyJson.error?.details?.reason).toBe('identity_verification_disabled');

    const wdRes = await request.post('/api/v1/withdrawals', {
      headers,
      data: {},
    });
    expect([401, 503]).toContain(wdRes.status());
  });

  test('blocks unauthenticated API reads with 401 and cross-origin/bad-content-type mutations with 403', async ({
    request,
    baseURL,
  }) => {
    for (const path of [
      '/api/me',
      '/api/v1/me',
      '/api/v1/identity/status',
      '/api/v1/my-surveys/not-a-uuid',
    ]) {
      const res = await request.get(path);
      expect([401, 503]).toContain(res.status());
    }

    const crossOriginRes = await request.post('/api/v1/withdrawals', {
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.example',
      },
      data: {},
    });
    expect(crossOriginRes.status()).toBe(403);
    const crossOriginJson = await crossOriginRes.json();
    expect(crossOriginJson.error?.code).toBe('ERR_FORBIDDEN');
    expect(crossOriginJson.error?.details?.reason).toBe('csrf_origin_mismatch');

    const allowedOrigin = await resolveAllowedOrigin(request, baseURL);
    const badCtRes = await request.post('/api/v1/my-surveys', {
      headers: {
        'content-type': 'text/plain',
        origin: allowedOrigin,
      },
      data: 'not-json',
    });
    expect(badCtRes.status()).toBe(403);
    const badCtJson = await badCtRes.json();
    expect(badCtJson.error?.code).toBe('ERR_FORBIDDEN');
  });
});
