import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { problem } from '@/modules/surveys/builder';
import {
  extractGoogleFormPayload,
  parseGoogleFormHtml,
  validateGoogleFormUrl,
} from '@/modules/surveys/google-forms-import';

const { getUser } = vi.hoisted(() => ({
  getUser: vi.fn(),
}));

vi.mock('@/lib/supabase/v1', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser } }),
}));

import { POST as importGoogleForm } from '@/app/api/v1/my-surveys/import-google-form/route';

function makeSampleFormHtml(): string {
  // Mirrors Google Forms `FB_PUBLIC_LOAD_DATA_` structure across all question types
  const payload = [
    null,
    [
      'แบบสอบถามสำรวจพฤติกรรมการดื่มกาแฟในชีวิตประจำวัน',
      [
        // Type 0: Short answer (with "];" embedded inside string to test balanced parser)
        [101, 'ชื่อเล่นของคุณ (ไม่ต้องใส่ชื่อจริง [ตัวอย่าง]; เช่น โอม)', 'ใช้เพื่อการอ้างอิง', 0, [[1001, null, 1]]],
        // Type 0 with numeric validation ([1, ...]) -> number
        [102, 'คุณดื่มกาแฟเฉลี่ยกี่แก้วต่อสัปดาห์', '', 0, [[1002, null, 1, null, [[1, 4, ['0']]]]]],
        // Type 1: Paragraph
        [103, 'เหตุผลหลักที่เลือกร้านกาแฟประจำ', '', 1, [[1003, null, 0]]],
        // Type 2: Multiple choice (with duplicate & "Other" option)
        [
          104,
          'เมนูกาแฟที่สั่งบ่อยที่สุด',
          '',
          2,
          [
            [
              1004,
              [
                ['อเมริกาโน่'],
                ['ลาเต้'],
                ['อเมริกาโน่'], // duplicate should be deduped
                ['', null, null, null, 1], // Google Forms "Other" option
              ],
              1,
            ],
          ],
        ],
        // Type 3: Dropdown
        [105, 'ช่วงเวลาที่ซื้อกาแฟบ่อยที่สุด', '', 3, [[1005, [['เช้า'], ['กลางวัน'], ['บ่าย']], 1]]],
        // Type 4: Checkboxes
        [106, 'ช่องทางที่สั่งซื้อ', '', 4, [[1006, [['หน้าร้าน'], ['เดลิเวอรี'], ['สั่งล่วงหน้าผ่านแอป']], 1]]],
        // Type 8: Section break
        [107, 'ส่วนที่ 2 · ความพึงพอใจ', 'ประเมินความพึงพอใจโดยรวม', 8],
        // Type 5: Linear scale 1–5 -> rating
        [
          108,
          'ความพึงพอใจโดยรวมต่อรสชาติ',
          '',
          5,
          [[1008, [['1'], ['2'], ['3'], ['4'], ['5']], 1, ['น้อยที่สุด', 'มากที่สุด']]],
        ],
        // Type 5: Linear scale 1–7 -> single_choice with labeled endpoints
        [
          109,
          'แนวโน้มในการแนะนำเพื่อน',
          '',
          5,
          [[1009, [['1'], ['2'], ['3'], ['4'], ['5'], ['6'], ['7']], 1, ['ไม่แนะนำ', 'แนะนำอย่างยิ่ง']]],
        ],
        // Type 9: Date
        [110, 'วันที่ซื้อกาแฟครั้งล่าสุด', '', 9, [[1010, null, 0]]],
        // Type 7: Grid (1 multiple-choice row + 1 checkbox row)
        [
          111,
          'ประเมินปัจจัยการเลือกร้าน',
          'เลือกคะแนนในแต่ละด้าน',
          7,
          [
            [1011, [['น้อย'], ['ปานกลาง'], ['มาก']], 1, ['ราคา'], null, null, null, null, null, null, null, [0]],
            [1012, [['เช้า'], ['บ่าย']], 0, ['ช่วงโปรโมชันที่ชอบ'], null, null, null, null, null, null, null, [1]],
          ],
        ],
        // Type 13: File upload -> skipped
        [112, 'แนบใบเสร็จ', '', 13, [[1013, null, 0]]],
        // Type 10: Time -> skipped
        [113, 'เวลาที่เข้าร้าน', '', 10, [[1014, null, 0]]],
      ],
      null,
      null,
      null,
      null,
      null,
      null,
      'แบบสอบถามพฤติกรรมผู้บริโภคกาแฟ',
    ],
    null,
    'coffee-survey-file',
  ];

  return `<!doctype html><html><head><title>Test - Google Forms</title></head><body><script>var FB_PUBLIC_LOAD_DATA_ = ${JSON.stringify(payload)};</script></body></html>`;
}

describe('Google Forms URL validation (SSRF allowlist)', () => {
  it('accepts valid docs.google.com/forms and forms.gle HTTPS URLs and normalizes /edit', () => {
    const view = validateGoogleFormUrl(
      'https://docs.google.com/forms/d/e/1FAIpQLScExample123/viewform?usp=sf_link',
    );
    expect(view.ok).toBe(true);

    const edit = validateGoogleFormUrl(
      'https://docs.google.com/forms/d/1AbCdEfGhIjKlMnOpQrStUv/edit#responses',
    );
    expect(edit).toEqual({
      ok: true,
      url: 'https://docs.google.com/forms/d/1AbCdEfGhIjKlMnOpQrStUv/viewform',
    });

    const short = validateGoogleFormUrl('https://forms.gle/AbCd1234EfGh');
    expect(short).toEqual({ ok: true, url: 'https://forms.gle/AbCd1234EfGh' });
  });

  it('rejects non-HTTPS, private hosts, credentials, non-form Google URLs, and arbitrary domains', () => {
    for (const bad of [
      '',
      'http://docs.google.com/forms/d/e/123/viewform',
      'https://127.0.0.1/forms/d/e/123/viewform',
      'https://169.254.169.254/latest/meta-data',
      'https://localhost:3000/forms/d/e/123/viewform',
      'https://docs.google.com/spreadsheets/d/123/edit',
      'https://evil.example/forms/d/e/123/viewform',
      'https://user:pass@docs.google.com/forms/d/e/123/viewform',
      'https://docs.google.com:8443/forms/d/e/123/viewform',
      'https://forms.gle/',
    ]) {
      expect(validateGoogleFormUrl(bad).ok).toBe(false);
    }
  });
});

describe('Google Forms HTML parser & TobDee Draft mapper', () => {
  it('extracts FB_PUBLIC_LOAD_DATA_ cleanly even with embedded ]; inside strings', () => {
    const html = makeSampleFormHtml();
    const raw = extractGoogleFormPayload(html);
    expect(Array.isArray(raw)).toBe(true);
  });

  it('maps sections, choices, scales, grids, numbers, dates, and produces a valid TobDee Draft', () => {
    const imported = parseGoogleFormHtml(makeSampleFormHtml());

    expect(imported.title).toBe('แบบสอบถามพฤติกรรมผู้บริโภคกาแฟ');
    expect(imported.description).toContain('พฤติกรรมการดื่มกาแฟ');
    expect(imported.draft.sections).toHaveLength(2);
    expect(imported.draft.sections[1].title).toBe('ส่วนที่ 2 · ความพึงพอใจ');

    const sec1 = imported.draft.sections[0].questions;
    expect(sec1.map((q) => q.question_type)).toEqual([
      'short_text',
      'number',
      'long_text',
      'single_choice',
      'single_choice',
      'multiple_choice',
    ]);
    // Duplicate option removed and "Other" mapped cleanly
    expect(sec1[3].options.map((o) => o.label)).toEqual(['อเมริกาโน่', 'ลาเต้', 'อื่น ๆ']);
    expect(imported.report.warnings.some((w) => w.includes('ลบตัวเลือกที่ซ้ำกัน'))).toBe(true);

    const sec2 = imported.draft.sections[1].questions;
    expect(sec2.map((q) => q.question_type)).toEqual([
      'rating',          // 1-5 scale
      'single_choice',   // 1-7 scale preserved
      'date',            // date
      'single_choice',   // MC grid row 1
      'multiple_choice', // checkbox grid row 2
    ]);
    expect(sec2[0].description).toContain('1 = น้อยที่สุด');
    expect(sec2[1].options).toHaveLength(7);
    expect(sec2[1].options[0].label).toBe('1 (ไม่แนะนำ)');
    expect(sec2[3].text).toBe('ประเมินปัจจัยการเลือกร้าน — ราคา');
    expect(sec2[4].text).toBe('ประเมินปัจจัยการเลือกร้าน — ช่วงโปรโมชันที่ชอบ');

    // Unsupported types reported cleanly
    expect(imported.report.skipped).toHaveLength(2);
    expect(imported.report.converted).toHaveLength(2);
    expect(imported.report.totalQuestions).toBe(11);

    // Must pass SurveyEditor's built-in `problem()` validator with zero issues
    expect(problem(imported.draft)).toBeNull();
  });
});

describe('POST /api/v1/my-surveys/import-google-form API', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('requires authentication and rejects non-Google-Form URLs', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    const unauth = await importGoogleForm(
      new Request('http://localhost/api/v1/my-surveys/import-google-form', {
        method: 'POST',
        body: JSON.stringify({ url: 'https://forms.gle/AbCd1234' }),
      }),
    );
    expect(unauth.status).toBe(401);

    const badHost = await importGoogleForm(
      new Request('http://localhost/api/v1/my-surveys/import-google-form', {
        method: 'POST',
        body: JSON.stringify({ url: 'https://169.254.169.254/forms' }),
      }),
    );
    expect(badHost.status).toBe(400);
  });

  it('blocks SSRF redirects and surfaces clear error when Google requires sign-in', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: 'https://accounts.google.com/ServiceLogin?continue=...' },
      }),
    ) as unknown as typeof fetch;

    const loginReq = await importGoogleForm(
      new Request('http://localhost/api/v1/my-surveys/import-google-form', {
        method: 'POST',
        body: JSON.stringify({ url: 'https://forms.gle/PrivateForm1' }),
      }),
    );
    expect(loginReq.status).toBe(422);
    const loginJson = await loginReq.json();
    expect(loginJson.error.details.reason).toBe('form_requires_login');

    global.fetch = vi.fn().mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: 'http://127.0.0.1:8080/internal' },
      }),
    ) as unknown as typeof fetch;

    const ssrfReq = await importGoogleForm(
      new Request('http://localhost/api/v1/my-surveys/import-google-form', {
        method: 'POST',
        body: JSON.stringify({ url: 'https://forms.gle/SneakyForm1' }),
      }),
    );
    expect(ssrfReq.status).toBe(422);
    const ssrfJson = await ssrfReq.json();
    expect(ssrfJson.error.details.reason).toBe('blocked_redirect');
  });

  it('follows forms.gle redirect to docs.google.com/forms and returns imported draft', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: {
            location: 'https://docs.google.com/forms/d/e/1FAIpQLScValid/viewform',
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response(makeSampleFormHtml(), {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
      ) as unknown as typeof fetch;

    const res = await importGoogleForm(
      new Request('http://localhost/api/v1/my-surveys/import-google-form', {
        method: 'POST',
        body: JSON.stringify({ url: 'https://forms.gle/CoffeeSurvey1' }),
      }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.data.title).toBe('แบบสอบถามพฤติกรรมผู้บริโภคกาแฟ');
    expect(json.data.report.totalQuestions).toBe(11);
  });
});
