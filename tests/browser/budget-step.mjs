// Read-only browser verification for Prompt 5/9 (#budget slow-load, retry, price breakdown, pre-publish blockers).
// Explicitly verifies ZERO calls to POST /topup and ZERO calls to POST /publish.
// Run: node tests/browser/budget-step.mjs
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';

const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    loader: 'tsx',
    contents: `
      import './src/components/brand/palette.css';
      import './src/components/profile-ui/workspace.css';
      import './src/components/profile-ui/respondent.css';
      import './src/components/ui/state-blocks.css';
      import { createRoot } from 'react-dom/client';
      import { ProjectSetup } from './src/components/surveys/ProjectSetup';

      const sampleProject = {
        id: 'project',
        title: 'แบบสอบถามพฤติกรรมการออม',
        description: 'ศึกษาพฤติกรรมการออมของคนทำงาน',
        objective: 'ศึกษาพฤติกรรมการออมของคนทำงานในประเทศไทย',
        category: 'general_low_risk',
        researcher_type: 'student',
        institution_name: 'มหาวิทยาลัยตัวอย่าง',
        advisor_name: null,
        status: 'DRAFT',
      };

      createRoot(document.querySelector('main')).render(
        <div className="cp-view">
          <ProjectSetup projectId="project" initialProject={sampleProject} />
        </div>
      );
    `,
  },
  plugins: [
    {
      name: 'local',
      setup(b) {
        b.onResolve({ filter: /^next[/](link|navigation)$/ }, (args) => ({
          path: args.path,
          namespace: 'test',
        }));
        b.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
          contents:
            "export default 'a'; export const useRouter = () => ({ push: (href) => location.assign(href), refresh: () => {} });",
        }));
      },
    },
  ],
  bundle: true,
  jsx: 'automatic',
  write: false,
  outdir: 'out',
  external: ['/brand/*'],
  define: { 'process.env.NODE_ENV': '"production"' },
});

const css = bundle.outputFiles.find((f) => f.path.endsWith('.css')).text;
const js = bundle.outputFiles.find((f) => f.path.endsWith('.js')).text;

const samplePublication = {
  versionId: 'v1',
  versionNumber: 1,
  updatedAt: '2026-12-27T00:00:00.000Z',
  projectStatus: 'DRAFT',
  locked: false,
  sandbox: true,
  questionCount: 5,
  minutes: 4,
  reward: 2000,
  fee: 0,
  bps: 0,
  target: 50,
  criteria: {},
  quotaLabel: 'กลุ่มเป้าหมาย',
  supported: true,
  versionPublished: false,
  completed: 0,
  reserved: 0,
  available: 0,
  required: 100000,
  blockers: [
    'MISSING_AI_ETHICS_SCREENING',
    'ADMIN_REVIEW_REQUIRED',
    'INSUFFICIENT_PROJECT_FUNDING',
  ],
  documents: [],
  ethicsRequired: false,
  screened: false,
  settingsFrozen: false,
  canSubmit: false,
  storageReady: true,
  serviceFeeChargingEnabled: false,
};

const htmlShell =
  '<!DOCTYPE html><meta charset=utf-8><meta name="viewport" content="width=device-width"><style>' +
  '*{box-sizing:border-box}body,p,h1,h2,h3,fieldset{margin:0}fieldset{padding:0;border:0;min-width:0}body{padding:12px}button{font:inherit}.min-w-0{min-width:0}.sr-only{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}' +
  css +
  '</style><main class="td-work"></main><script>' +
  js +
  '</script>';

const browser = await chromium.launch({ channel: 'chrome' });
let topupCalls = 0;
let publishPostCalls = 0;

try {
  // Scenario 1: Slow GET /publish (> 5s) shows SlowLoadNotice + Retry, then recovers without topup/publish
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    let getPublishCalls = 0;

    await page.route('**/*', async (route) => {
      const req = route.request();
      const url = req.url();
      if (url.startsWith('http://localhost/my-surveys/project/settings')) {
        return route.fulfill({ contentType: 'text/html', body: htmlShell });
      }
      if (url.endsWith('/topup')) {
        topupCalls += 1;
        return route.abort();
      }
      if (url.endsWith('/publish')) {
        if (req.method() === 'POST') {
          publishPostCalls += 1;
          return route.abort();
        }
        getPublishCalls += 1;
        if (getPublishCalls === 1) {
          // Hold > 5s so SlowLoadNotice triggers
          await new Promise((r) => setTimeout(r, 7000));
        }
        return route.fulfill({
          json: { ok: true, data: samplePublication, meta: { isMock: true, mode: 'sandbox' } },
        });
      }
      return route.abort();
    });

    await page.goto('http://localhost/my-surveys/project/settings#budget');
    await expect(page.locator('.cp-wiz-loading')).toBeVisible();

    // After 5s, SlowLoadNotice and retry button must appear
    await expect(
      page.getByText('กำลังโหลดข้อมูลโควตาและงบประมาณนานกว่าปกติ'),
    ).toBeVisible({ timeout: 6500 });
    const retryBtn = page.locator('.td-slow-notice button', { hasText: 'ลองโหลดใหม่' });
    await expect(retryBtn).toBeVisible();

    // Click Retry -> second GET /publish resolves immediately
    await retryBtn.click();
    await expect(page.locator('#budget')).toBeVisible({ timeout: 4000 });

    // Verify separated price components and net total
    await expect(page.getByText('งบรางวัลผู้ตอบ — 100% เพื่อผู้ตอบ')).toBeVisible();
    await expect(page.getByText('ค่าบริการแพลตฟอร์ม — แยกจากงบรางวัล (0%)')).toBeVisible();
    await expect(page.getByText('ยอดสุทธิที่ผู้ตอบได้รับต่อคน (ไม่หักจากรางวัล)')).toBeVisible();
    await expect(page.getByText('ยอดรวมสุทธิที่ต้องกันงบก่อนเผยแพร่')).toBeVisible();

    // Verify pre-publish blockers list is preserved inside Step 3
    await expect(page.getByText('สิ่งที่ต้องดำเนินการก่อนเผยแพร่ (3 รายการ)')).toBeVisible();
    await expect(page.locator('.cp-budget-blockers')).toContainText('ตรวจความเสี่ยงเบื้องต้น');
    await expect(page.locator('.cp-budget-blockers')).toContainText('อนุมัติโครงการจากผู้ดูแล');

    assert.deepEqual(pageErrors, []);
    await page.close();
  }

  // Scenario 2: Failed GET /publish -> ErrorState + switching steps never hangs on skeleton -> Retry recovers & Step 5 checklist intact
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    let getPublishCalls = 0;

    await page.route('**/*', async (route) => {
      const req = route.request();
      const url = req.url();
      if (url.startsWith('http://localhost/my-surveys/project/settings')) {
        return route.fulfill({ contentType: 'text/html', body: htmlShell });
      }
      if (url.endsWith('/topup')) {
        topupCalls += 1;
        return route.abort();
      }
      if (url.endsWith('/publish')) {
        if (req.method() === 'POST') {
          publishPostCalls += 1;
          return route.abort();
        }
        getPublishCalls += 1;
        if (getPublishCalls === 1) {
          return route.fulfill({
            status: 500,
            json: { ok: false, error: { code: 'ERR_INTERNAL_ERROR', messageKey: 'errors.internal_error' } },
          });
        }
        return route.fulfill({
          json: { ok: true, data: samplePublication, meta: { isMock: true, mode: 'sandbox' } },
        });
      }
      return route.abort();
    });

    await page.goto('http://localhost/my-surveys/project/settings#budget');
    await expect(page.getByText('โหลดข้อมูลโควตาและงบประมาณไม่สำเร็จ')).toBeVisible({ timeout: 4000 });

    // Switch to Step 1 and back to Step 3: must still show ErrorState (never stuck skeleton!)
    await page.locator('.cp-wiz-step-btn', { hasText: 'ข้อมูลโครงการ' }).click();
    await expect(page.locator('form')).toBeVisible();
    await page.locator('.cp-wiz-step-btn', { hasText: 'โควตาและงบประมาณ' }).click();
    await expect(page.getByText('โหลดข้อมูลโควตาและงบประมาณไม่สำเร็จ')).toBeVisible();
    await expect(page.locator('.cp-wiz-loading')).toHaveCount(0);

    // Click Retry -> recovers cleanly
    await page.locator('.td-state-error button', { hasText: 'ลองโหลดใหม่' }).click();
    await expect(page.locator('#budget')).toBeVisible({ timeout: 4000 });

    // Navigate to Step 5 (#summary) -> full pre-publish checklist & price breakdown preserved
    await page.locator('.cp-wiz-step-btn', { hasText: 'สรุปและเผยแพร่' }).click();
    await expect(page.locator('#summary')).toBeVisible();
    await expect(page.getByText('ความพร้อมก่อนเผยแพร่')).toBeVisible();
    await expect(page.getByText('งบรางวัลผู้ตอบรวม (100% เพื่อผู้ตอบ)')).toBeVisible();
    await expect(page.getByText('ค่าบริการแพลตฟอร์มแยกจากงบรางวัล (0%)')).toBeVisible();
    await expect(page.getByRole('button', { name: 'เผยแพร่โครงการ' })).toBeDisabled();

    assert.deepEqual(pageErrors, []);
    await page.close();
  }

  // Strictly assert zero topup / zero publish mutations
  assert.equal(topupCalls, 0, 'Must never call POST /topup during read-only test');
  assert.equal(publishPostCalls, 0, 'Must never call POST /publish during read-only test');
  console.log('budget-step.mjs PASSED (slow-load >5s, error+step-switch, retry, breakdown, blockers, 0 topup/publish)');
} finally {
  await browser.close();
}
