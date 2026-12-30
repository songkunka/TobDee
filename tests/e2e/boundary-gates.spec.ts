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

  test('enforces fail-closed identity/eKYC, payment webhook, and withdrawal safety gates', async ({
    request,
    baseURL,
  }) => {
    const allowedOrigin = await resolveAllowedOrigin(request, baseURL);
    const headers = {
      'content-type': 'application/json',
      origin: allowedOrigin,
    };

    // 1. ThaID RP OIDC callback: always fail-closed (503) without authorized ThaID RP session
    const callbackRes = await request.get('/api/v1/identity/callback');
    expect(callbackRes.status()).toBe(503);
    const callbackJson = await callbackRes.json();
    expect(callbackJson.ok).toBe(false);
    expect([
      'identity_verification_disabled',
      'thaid_rp_not_authorized',
      'thaid_rp_credentials_missing',
      'didit_credentials_missing',
      'iapp_credentials_missing',
    ]).toContain(callbackJson.error?.details?.reason);

    // 2. Identity session creation: 503 when disabled, or 401 unauthenticated when a live provider is active
    const sessionRes = await request.post('/api/v1/identity/sessions', {
      headers,
      data: {},
    });
    expect([401, 503]).toContain(sessionRes.status());
    const sessionJson = await sessionRes.json();
    expect(sessionJson.ok).toBe(false);
    if (sessionRes.status() === 503) {
      expect([
        'identity_verification_disabled',
        'didit_credentials_missing',
        'iapp_credentials_missing',
        'thaid_rp_credentials_missing',
      ]).toContain(sessionJson.error?.details?.reason);
    } else {
      expect(sessionJson.error?.code).toBe('ERR_UNAUTHENTICATED');
    }

    // 3. Didit webhook: 503 when disabled/inactive, or 401 missing signature when Didit is active
    const diditWebhookRes = await request.post('/api/v1/identity/webhooks/didit', {
      headers: { 'content-type': 'application/json' },
      data: {},
    });
    expect([401, 503]).toContain(diditWebhookRes.status());
    const diditWebhookJson = await diditWebhookRes.json();
    expect(diditWebhookJson.ok).toBe(false);
    if (diditWebhookRes.status() === 503) {
      expect([
        'identity_verification_disabled',
        'didit_credentials_missing',
      ]).toContain(diditWebhookJson.error?.details?.reason);
    } else {
      expect(diditWebhookJson.error?.code).toBe('ERR_UNAUTHENTICATED');
      expect(diditWebhookJson.error?.details?.reason).toBe('missing_signature_headers');
    }

    // 4. iApp verify: 503 when disabled/inactive, or 401 unauthenticated when iApp is active
    const iappVerifyRes = await request.post('/api/v1/identity/iapp/verify', {
      headers,
      data: {},
    });
    expect([401, 503]).toContain(iappVerifyRes.status());
    const iappVerifyJson = await iappVerifyRes.json();
    expect(iappVerifyJson.ok).toBe(false);
    if (iappVerifyRes.status() === 503) {
      expect([
        'identity_verification_disabled',
        'iapp_credentials_missing',
        'iapp_not_configured',
      ]).toContain(iappVerifyJson.error?.details?.reason);
    } else {
      expect(iappVerifyJson.error?.code).toBe('ERR_UNAUTHENTICATED');
    }

    // 5. Withdrawals: strictly closed (401 unauth or 503 disabled)
    const wdRes = await request.post('/api/v1/withdrawals', {
      headers,
      data: {},
    });
    expect([401, 503]).toContain(wdRes.status());

    // 6. Payment webhooks (Stripe & Omise): 503 when disabled/inactive, or 401 unsigned/invalid when active
    const stripeWebhookRes = await request.post('/api/v1/payment/webhooks/stripe', {
      headers: { 'content-type': 'application/json' },
      data: {},
    });
    expect([401, 503]).toContain(stripeWebhookRes.status());
    const stripeWebhookJson = await stripeWebhookRes.json();
    expect(stripeWebhookJson.ok).toBe(false);
    if (stripeWebhookRes.status() === 503) {
      expect([
        'payment_gateway_disabled',
        'stripe_credentials_missing',
        'stripe_not_configured',
        'omise_credentials_missing',
      ]).toContain(stripeWebhookJson.error?.details?.reason);
    } else {
      expect(stripeWebhookJson.error?.code).toBe('ERR_UNAUTHENTICATED');
      expect(stripeWebhookJson.error?.details?.reason).toBe('missing_signature_header');
    }

    const omiseWebhookRes = await request.post('/api/v1/payment/webhooks/omise', {
      headers: { 'content-type': 'application/json' },
      data: {},
    });
    expect([401, 503]).toContain(omiseWebhookRes.status());
    const omiseWebhookJson = await omiseWebhookRes.json();
    expect(omiseWebhookJson.ok).toBe(false);
    if (omiseWebhookRes.status() === 503) {
      expect([
        'payment_gateway_disabled',
        'omise_credentials_missing',
        'omise_not_configured',
        'stripe_credentials_missing',
      ]).toContain(omiseWebhookJson.error?.details?.reason);
    } else {
      expect(omiseWebhookJson.error?.code).toBe('ERR_UNAUTHENTICATED');
    }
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
