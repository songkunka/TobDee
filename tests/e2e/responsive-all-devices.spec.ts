import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

interface DeviceViewport {
  name: string;
  width: number;
  height: number;
  isMobile: boolean;
}

const DEVICE_MATRIX: readonly DeviceViewport[] = [
  { name: 'iPhone SE', width: 320, height: 568, isMobile: true },
  { name: 'Android Compact', width: 360, height: 800, isMobile: true },
  { name: 'iPhone Standard', width: 375, height: 667, isMobile: true },
  { name: 'iPhone 14/15', width: 390, height: 844, isMobile: true },
  { name: 'iPhone Pro Max', width: 430, height: 932, isMobile: true },
  { name: 'Mobile Landscape', width: 667, height: 375, isMobile: true },
  { name: 'iPad Mini Portrait', width: 768, height: 1024, isMobile: false },
  { name: 'iPad Landscape', width: 1024, height: 768, isMobile: false },
  { name: 'Desktop', width: 1280, height: 800, isMobile: false },
] as const;

const PUBLIC_AND_AUTH_ROUTES = [
  '/',
  '/login',
  '/register',
  '/terms',
  '/privacy',
  '/ethics',
  '/refund',
] as const;

const THEME_MODES = ['light', 'dark'] as const;
const THEME_STORAGE_KEY = 'tobdee:theme';
const SCREENSHOT_DIR =
  'C:/Users/WINDOWS/.gemini/antigravity/brain/bef11e1c-d674-429b-a90b-5b88810a136e/screenshots';

function readCssFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf8').replace(
    /^@import\s+[^;]+;\s*$/gm,
    '',
  );
}

async function applyTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.evaluate(
    ({ mode, storageKey }) => {
      try {
        window.localStorage.setItem(storageKey, mode);
      } catch {
        // Ignore storage restrictions on opaque origins (e.g. about:blank setContent)
      }
      document.documentElement.dataset.theme = mode;
      document.documentElement.style.colorScheme = mode;
    },
    { mode: theme, storageKey: THEME_STORAGE_KEY },
  );
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        requestAnimationFrame(() => requestAnimationFrame(() => done()));
      }),
  );
}

async function assertViewportContainmentAndControls(
  page: Page,
  contextLabel: string,
  checkMobileInputFontSize: boolean,
): Promise<void> {
  const metrics = await page.evaluate((shouldCheckInputs) => {
    const innerWidth = window.innerWidth;
    const scrollWidth = document.documentElement.scrollWidth;

    const smallInputs: Array<{ name: string; type: string; fontSize: number }> = [];
    if (shouldCheckInputs) {
      const inputs = Array.from(
        document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
          'input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="range"]):not([type="file"]):not([type="submit"]):not([type="button"]), textarea, select',
        ),
      );
      for (const el of inputs) {
        const style = window.getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        const isVisible =
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          rect.width > 0 &&
          rect.height > 0;
        if (!isVisible) continue;
        const fontSize = Number.parseFloat(style.fontSize);
        if (Number.isFinite(fontSize) && fontSize < 16) {
          smallInputs.push({
            name: el.getAttribute('name') || el.id || el.tagName.toLowerCase(),
            type: el.getAttribute('type') || el.tagName.toLowerCase(),
            fontSize,
          });
        }
      }
    }

    const ctaSelector = [
      'button[type="submit"]',
      'a.tb-action',
      'a.td-primary',
      'a.cp-btn-primary',
      'a.pf-btn-primary',
      'a.pf-verify-cta',
      'button.btn-pill-dark',
      'button.btn-primary',
    ].join(', ');

    const overflowingCtas: Array<{ text: string; right: number; innerWidth: number }> = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(ctaSelector))) {
      const style = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const isVisible =
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        rect.width > 0 &&
        rect.height > 0;
      if (!isVisible) continue;
      if (rect.right > innerWidth + 1) {
        overflowingCtas.push({
          text: (el.textContent || '').trim().slice(0, 40),
          right: Math.round(rect.right * 10) / 10,
          innerWidth,
        });
      }
    }

    return {
      innerWidth,
      scrollWidth,
      smallInputs,
      overflowingCtas,
    };
  }, checkMobileInputFontSize);

  expect(
    metrics.scrollWidth,
    `Horizontal overflow on ${contextLabel}: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`,
  ).toBeLessThanOrEqual(metrics.innerWidth);

  expect(
    metrics.smallInputs,
    `Mobile inputs below 16px on ${contextLabel} trigger iOS Safari auto-zoom`,
  ).toEqual([]);

  expect(
    metrics.overflowingCtas,
    `Primary CTA button overflows viewport right edge on ${contextLabel}`,
  ).toEqual([]);
}

function buildCollectorResponsiveHarnessHtml(): string {
  const combinedCss = [
    readCssFile('src/components/brand/palette.css'),
    readCssFile('src/components/brand/dark-theme.css'),
    readCssFile('src/components/profile-ui/workspace.css'),
    readCssFile('src/components/profile-ui/respondent.css'),
    readCssFile('src/components/surveys/collector-pages.css'),
    readCssFile('src/components/surveys/my-surveys.css'),
    readCssFile('src/components/surveys/project-analytics.css'),
  ].join('\n');

  return `<!doctype html>
<html lang="th" data-theme="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      max-width: 100%;
      overflow-x: clip;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Tahoma", sans-serif;
      background: var(--td-canvas);
      color: var(--td-ink);
    }
    ${combinedCss}
  </style>
</head>
<body>
  <div class="td-work td-respondent">
    <header class="td-bar">
      <div class="td-width">
        <a class="td-header-brand" href="/my-surveys" aria-label="ตอบดี (TobDee)">
          <span class="td-brand-symbol-wrap">TD</span>
          <span class="td-brand-lockup-wrap">ตอบดี TobDee</span>
        </a>
        <div class="td-account">
          <button type="button" aria-label="การแจ้งเตือน" style="min-width:44px;min-height:44px;">•</button>
          <nav class="td-switch" aria-label="สลับพื้นที่">
            <a href="/surveys"><span>ผู้ตอบ</span></a>
            <a href="/my-surveys" aria-current="true"><span>ผู้เก็บข้อมูล</span></a>
          </nav>
        </div>
      </div>
    </header>

    <div class="td-width td-layout">
      <nav class="td-nav" data-area="collect" aria-label="เมนูเก็บข้อมูล">
        <a href="/my-surveys" aria-current="page">
          <span class="td-wide">แบบสอบถาม</span>
          <span class="td-small">โครงการ</span>
        </a>
        <a href="/my-surveys/create">
          <span class="td-wide">สร้างใหม่</span>
          <span class="td-small">สร้าง</span>
        </a>
        <a href="/my-surveys/analytics">
          <span class="td-wide">ผลลัพธ์และสถิติ</span>
          <span class="td-small">สถิติ</span>
        </a>
        <a href="/my-surveys/billing">
          <span class="td-wide">งบประมาณ</span>
          <span class="td-small">งบ</span>
        </a>
        <details class="td-small">
          <summary><span>เพิ่มเติม</span></summary>
        </details>
      </nav>

      <main id="workspace">
        <div class="cp-view">
          <header class="cp-head">
            <div class="cp-head-top">
              <div>
                <h1>โครงการแบบสอบถามของฉัน</h1>
                <p>จัดการโครงการ ตรวจสอบยอดตอบ และส่งออกรายงานวิจัย</p>
              </div>
              <div class="cp-head-actions">
                <a class="cp-btn-primary" href="/my-surveys/create">สร้างโครงการใหม่</a>
              </div>
            </div>
          </header>

          <section class="cp-card">
            <div class="cp-wiz-stepper-bar">
              <div class="cp-wiz-stepper" role="tablist" aria-label="ขั้นตอนสร้างโครงการ">
                <button type="button" class="cp-wiz-step-btn" data-active="true">
                  <span class="cp-wiz-step-num">1</span>
                  <span class="cp-wiz-step-label">ข้อมูลโครงการ</span>
                  <span class="cp-wiz-step-short">ข้อมูล</span>
                </button>
                <button type="button" class="cp-wiz-step-btn">
                  <span class="cp-wiz-step-num">2</span>
                  <span class="cp-wiz-step-label">คำถาม</span>
                  <span class="cp-wiz-step-short">คำถาม</span>
                </button>
                <button type="button" class="cp-wiz-step-btn">
                  <span class="cp-wiz-step-num">3</span>
                  <span class="cp-wiz-step-label">กลุ่มเป้าหมาย</span>
                  <span class="cp-wiz-step-short">กลุ่ม</span>
                </button>
                <button type="button" class="cp-wiz-step-btn">
                  <span class="cp-wiz-step-num">4</span>
                  <span class="cp-wiz-step-label">งบประมาณ</span>
                  <span class="cp-wiz-step-short">งบ</span>
                </button>
                <button type="button" class="cp-wiz-step-btn">
                  <span class="cp-wiz-step-num">5</span>
                  <span class="cp-wiz-step-label">เผยแพร่</span>
                  <span class="cp-wiz-step-short">เผยแพร่</span>
                </button>
              </div>
            </div>
          </section>

          <section class="ms-view">
            <div class="ms-tabs">
              <button type="button" class="ms-tab ms-tab-active">ทั้งหมด (4)</button>
              <button type="button" class="ms-tab">กำลังเก็บข้อมูล</button>
              <button type="button" class="ms-tab">ฉบับร่าง</button>
              <button type="button" class="ms-tab">ปิดรับคำตอบแล้ว</button>
            </div>
            <div class="ms-list">
              <article class="ms-row">
                <div class="ms-row-main">
                  <a class="ms-title-link" href="/my-surveys/demo">
                    แบบสำรวจพฤติกรรมการใช้จ่ายและการออมของคนทำงานรุ่นใหม่ในเขตเมืองใหญ่ ประจำปี 2569
                  </a>
                  <p class="ms-meta">ตอบแล้ว 120 / 200 คน · งบประมาณ 12,000 บาท</p>
                </div>
                <div class="ms-actions">
                  <a class="ms-act-edit" href="/my-surveys/demo/edit">แก้ไขคำถาม</a>
                  <a class="ms-act-manage" href="/my-surveys/demo">จัดการโครงการ</a>
                </div>
              </article>
            </div>
          </section>

          <section class="pa-report-root">
            <article class="pa-crosstab-card">
              <h2>ตารางไขว้เปรียบเทียบตามกลุ่มตัวอย่าง</h2>
              <div class="pa-crosstab-scroll">
                <table class="pa-crosstab-table" style="min-width:520px;width:100%;">
                  <thead>
                    <tr>
                      <th>กลุ่มตัวอย่าง</th>
                      <th>เห็นด้วยมาก</th>
                      <th>เห็นด้วย</th>
                      <th>ปานกลาง</th>
                      <th>ไม่เห็นด้วย</th>
                      <th>รวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>กรุงเทพฯ และปริมณฑล</td>
                      <td>42</td>
                      <td>31</td>
                      <td>18</td>
                      <td>9</td>
                      <td>100</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </article>
          </section>
        </div>
      </main>
    </div>
  </div>
</body>
</html>`;
}

function buildProfileResponsiveHarnessHtml(): string {
  const combinedCss = [
    readCssFile('src/components/brand/palette.css'),
    readCssFile('src/components/brand/dark-theme.css'),
    readCssFile('src/components/profile-ui/workspace.css'),
    readCssFile('src/components/profile-ui/respondent.css'),
    readCssFile('src/app/(app)/profile/profile.css'),
  ].join('\n');

  return `<!doctype html>
<html lang="th" data-theme="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      max-width: 100%;
      overflow-x: clip;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Tahoma", sans-serif;
      background: var(--td-canvas);
      color: var(--td-ink);
    }
    ${combinedCss}
  </style>
</head>
<body>
  <div class="td-work td-respondent">
    <header class="td-bar">
      <div class="td-width">
        <a class="td-header-brand" href="/surveys" aria-label="ตอบดี (TobDee)">
          <span class="td-brand-symbol-wrap">TD</span>
          <span class="td-brand-lockup-wrap">ตอบดี TobDee</span>
        </a>
        <div class="td-account">
          <nav class="td-switch" aria-label="สลับพื้นที่">
            <a href="/surveys" aria-current="true"><span>ผู้ตอบ</span></a>
            <a href="/my-surveys"><span>ผู้เก็บข้อมูล</span></a>
          </nav>
        </div>
      </div>
    </header>

    <div class="td-width td-layout">
      <nav class="td-nav" data-area="answer" aria-label="เมนูตอบ">
        <a href="/surveys"><span class="td-wide">แบบสอบถาม</span><span class="td-small">แบบสอบถาม</span></a>
        <a href="/wallet"><span class="td-wide">กระเป๋าเงิน</span><span class="td-small">กระเป๋า</span></a>
        <a href="/history"><span class="td-wide">ประวัติการตอบ</span><span class="td-small">ประวัติ</span></a>
        <details class="td-small">
          <summary><span>เพิ่มเติม</span></summary>
        </details>
      </nav>

      <main id="workspace">
        <div class="pf-view">
          <section class="pf-hero" aria-label="ภาพรวมบัญชี">
            <div class="pf-hero-main">
              <div class="pf-avatar-wrap">
                <button type="button" class="pf-avatar-trigger" aria-label="อัปโหลดรูปโปรไฟล์">VT</button>
              </div>
              <div class="pf-name-block">
                <div class="pf-name-display">
                  <div class="pf-name-row">
                    <h1>VORAPONG TINCHUAY</h1>
                    <button
                      type="button"
                      class="pf-pencil-btn"
                      aria-label="แก้ไขชื่อแสดงผล"
                      title="แก้ไขชื่อแสดงผล"
                    >✎</button>
                  </div>
                </div>
                <p class="pf-email">vorapong.tinchuay@example.org</p>
              </div>
            </div>
            <div class="pf-hero-actions">
              <a href="/onboarding" class="pf-btn-primary">ตั้งค่าข้อมูลจับคู่แบบสอบถาม</a>
            </div>
          </section>

          <div class="pf-sections">
            <section class="pf-card">
              <div class="pf-card-head">
                <div>
                  <h2>ข้อมูลบัญชีหลัก</h2>
                  <p>ข้อมูลบัญชีและความเป็นส่วนตัวของคุณ ไม่เปิดเผยต่อผู้วิจัย</p>
                </div>
              </div>
              <dl class="pf-fields pf-fields-single">
                <div class="pf-field">
                  <dt>ปีเกิด</dt>
                  <dd>ค.ศ. 2005</dd>
                </div>
                <div class="pf-field">
                  <dt>เกณฑ์อายุผู้ใช้งาน</dt>
                  <dd class="pf-field-ok">ผ่านเกณฑ์อายุ 20 ปีขึ้นไป</dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </main>
    </div>
  </div>
</body>
</html>`;
}

test.describe('All-Device Responsive Matrix (9 Viewports × Light & Dark Mode)', () => {
  test.describe.configure({ mode: 'serial' });

  for (const device of DEVICE_MATRIX) {
    test(`${device.name} (${device.width}×${device.height}) has zero overflow, zero errors, and mobile-safe controls across public & auth routes`, async ({
      page,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== 'desktop',
        'Matrix already covers all 9 mobile, tablet, landscape, and desktop viewports explicitly',
      );
      test.setTimeout(60_000);
      await page.setViewportSize({ width: device.width, height: device.height });

      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      page.on('pageerror', (err) => {
        pageErrors.push(err.message);
      });

      for (const route of PUBLIC_AND_AUTH_ROUTES) {
        const response = await page.goto(route, { waitUntil: 'networkidle' });
        expect(
          response?.status(),
          `Unexpected status on ${route} at ${device.width}×${device.height}`,
        ).toBe(200);
        await page.waitForLoadState('networkidle');

        if (route === '/login') {
          const emailOption = page.getByRole('button', { name: 'เข้าสู่ระบบด้วยอีเมล' });
          if (await emailOption.isVisible()) {
            await emailOption.click();
            await expect(page.getByLabel('อีเมลที่ใช้สมัคร')).toBeVisible();
          }
        }

        for (const theme of THEME_MODES) {
          await applyTheme(page, theme);
          await assertViewportContainmentAndControls(
            page,
            `${route} [${theme}] @ ${device.name} (${device.width}×${device.height})`,
            device.isMobile,
          );
        }
      }

      expect(consoleErrors, `Console errors at ${device.name}`).toEqual([]);
      expect(pageErrors, `Page errors at ${device.name}`).toEqual([]);
    });
  }
});

test.describe('Collector Workspace & Profile All-Device Layout Verification', () => {
  test('unauthenticated /my-surveys and /profile redirect cleanly to /login without auth bypass', async ({
    request,
  }) => {
    for (const protectedRoute of ['/my-surveys', '/my-surveys/create', '/profile']) {
      const response = await request.get(protectedRoute, { maxRedirects: 0 });
      expect([302, 307]).toContain(response.status());
      const location = response.headers()['location'] ?? '';
      expect(location).toMatch(
        new RegExp(`/login\\?next=${encodeURIComponent(protectedRoute)}(?:&|$)`),
      );
    }
  });

  test('Collector shell, 5-tab mobile bottom nav, 5-step wizard, and Cross-Tab table fit all 9 viewports in Light & Dark mode', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const html = buildCollectorResponsiveHarnessHtml();

    for (const device of DEVICE_MATRIX) {
      await page.setViewportSize({ width: device.width, height: device.height });
      await page.setContent(html, { waitUntil: 'load' });

      for (const theme of THEME_MODES) {
        await applyTheme(page, theme);
        await assertViewportContainmentAndControls(
          page,
          `Collector harness [${theme}] @ ${device.name} (${device.width}×${device.height})`,
          device.isMobile,
        );

        const navMetrics = await page.evaluate(() => {
          const innerWidth = window.innerWidth;
          const switchRect = document.querySelector('.td-switch')?.getBoundingClientRect();
          const navItems = Array.from(
            document.querySelectorAll<HTMLElement>(
              '.td-nav[data-area="collect"] > a, .td-nav[data-area="collect"] > details > summary',
            ),
          ).map((el) => {
            const r = el.getBoundingClientRect();
            return {
              text: (el.textContent || '').trim(),
              top: Math.round(r.top),
              right: Math.round(r.right * 10) / 10,
              height: Math.round(r.height),
            };
          });

          return {
            innerWidth,
            switchRight: switchRect ? Math.round(switchRect.right * 10) / 10 : 0,
            navItems,
          };
        });

        expect(
          navMetrics.switchRight,
          `Mode switcher overflows right edge at ${device.name} [${theme}]`,
        ).toBeLessThanOrEqual(navMetrics.innerWidth + 1);

        expect(navMetrics.navItems).toHaveLength(5);

        // Mobile & iPad Mini (< 56rem / 896px) use the fixed 5-column bottom bar
        if (device.width < 896) {
          const firstTop = navMetrics.navItems[0].top;
          for (const item of navMetrics.navItems) {
            expect(
              item.right,
              `Collector nav item "${item.text}" overflows viewport at ${device.name}`,
            ).toBeLessThanOrEqual(navMetrics.innerWidth + 1);
            expect(
              Math.abs(item.top - firstTop),
              `Collector bottom nav item "${item.text}" wrapped onto a second row at ${device.name}`,
            ).toBeLessThanOrEqual(3);
          }
        }
      }
    }
  });

  test('Profile hero inline name and 44px edit button stay aligned on one row across all 9 viewports in Light & Dark mode', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const html = buildProfileResponsiveHarnessHtml();

    for (const device of DEVICE_MATRIX) {
      await page.setViewportSize({ width: device.width, height: device.height });
      await page.setContent(html, { waitUntil: 'load' });

      for (const theme of THEME_MODES) {
        await applyTheme(page, theme);
        await assertViewportContainmentAndControls(
          page,
          `Profile harness [${theme}] @ ${device.name} (${device.width}×${device.height})`,
          device.isMobile,
        );

        const inlineMetrics = await page.evaluate(() => {
          const heading = document.querySelector<HTMLElement>('.pf-name-row h1');
          const pencil = document.querySelector<HTMLElement>('.pf-pencil-btn');
          const hRect = heading?.getBoundingClientRect();
          const pRect = pencil?.getBoundingClientRect();
          return {
            innerWidth: window.innerWidth,
            hRect: hRect
              ? {
                  top: hRect.top,
                  bottom: hRect.bottom,
                  right: hRect.right,
                }
              : null,
            pRect: pRect
              ? {
                  top: pRect.top,
                  bottom: pRect.bottom,
                  left: pRect.left,
                  right: pRect.right,
                  width: pRect.width,
                  height: pRect.height,
                }
              : null,
          };
        });

        expect(inlineMetrics.hRect).not.toBeNull();
        expect(inlineMetrics.pRect).not.toBeNull();
        if (inlineMetrics.hRect && inlineMetrics.pRect) {
          expect(inlineMetrics.pRect.width).toBeGreaterThanOrEqual(44);
          expect(inlineMetrics.pRect.height).toBeGreaterThanOrEqual(44);
          expect(inlineMetrics.pRect.right).toBeLessThanOrEqual(inlineMetrics.innerWidth + 1);
          // Pencil button must stay inline to the right of heading (never dropped onto a new line below it)
          expect(
            inlineMetrics.pRect.left,
            `Edit button wrapped below display name at ${device.name} [${theme}]`,
          ).toBeGreaterThanOrEqual(inlineMetrics.hRect.right - 2);
          expect(inlineMetrics.pRect.top).toBeLessThan(inlineMetrics.hRect.bottom);
        }
      }
    }
  });
});

test.describe('Walkthrough Evidence Screenshots (Opt-In via CAPTURE_WALKTHROUGH_SHOTS=1)', () => {
  test('captures crisp Light & Dark verification screenshots when CAPTURE_WALKTHROUGH_SHOTS=1', async ({
    page,
  }, testInfo) => {
    test.skip(
      process.env.CAPTURE_WALKTHROUGH_SHOTS !== '1',
      'Set CAPTURE_WALKTHROUGH_SHOTS=1 to capture walkthrough screenshots',
    );
    test.skip(
      testInfo.project.name !== 'desktop',
      'Capture walkthrough screenshots once per run under the desktop project',
    );
    test.setTimeout(60_000);

    mkdirSync(SCREENSHOT_DIR, { recursive: true });

    const liveShots: Array<{
      file: string;
      route: string;
      width: number;
      height: number;
      theme: 'light' | 'dark';
    }> = [
      { file: 'landing-390x844-light.png', route: '/', width: 390, height: 844, theme: 'light' },
      { file: 'landing-390x844-dark.png', route: '/', width: 390, height: 844, theme: 'dark' },
      { file: 'landing-1280x800-dark.png', route: '/', width: 1280, height: 800, theme: 'dark' },
      { file: 'login-390x844-dark.png', route: '/login', width: 390, height: 844, theme: 'dark' },
      {
        file: 'register-390x844-dark.png',
        route: '/register',
        width: 390,
        height: 844,
        theme: 'dark',
      },
      { file: 'ethics-390x844-dark.png', route: '/ethics', width: 390, height: 844, theme: 'dark' },
    ];

    for (const shot of liveShots) {
      await page.setViewportSize({ width: shot.width, height: shot.height });
      await page.goto(shot.route, { waitUntil: 'networkidle' });
      await applyTheme(page, shot.theme);
      await page.screenshot({
        path: resolve(SCREENSHOT_DIR, shot.file),
        fullPage: false,
      });
    }

    // Capture Collector & Profile responsive layout proofs at iPhone 14/15 (390×844) Dark Mode
    await page.setViewportSize({ width: 390, height: 844 });
    await page.setContent(buildCollectorResponsiveHarnessHtml(), { waitUntil: 'load' });
    await applyTheme(page, 'dark');
    await page.screenshot({
      path: resolve(SCREENSHOT_DIR, 'collector-shell-390x844-dark.png'),
      fullPage: false,
    });

    await page.setContent(buildProfileResponsiveHarnessHtml(), { waitUntil: 'load' });
    await applyTheme(page, 'dark');
    await page.screenshot({
      path: resolve(SCREENSHOT_DIR, 'profile-inline-390x844-dark.png'),
      fullPage: false,
    });
  });
});
