import { z } from 'zod';
import { apiError, apiSuccess } from '@/lib/api/response';
import { ERROR_CODES } from '@/lib/i18n/errors';
import { createSupabaseServerClient } from '@/lib/supabase/v1';
import {
  parseGoogleFormHtml,
  validateGoogleFormUrl,
} from '@/modules/surveys/google-forms-import';

export const dynamic = 'force-dynamic';

const MAX_REDIRECTS = 4;
const MAX_HTML_BYTES = 2 * 1024 * 1024; // 2 MB
const FETCH_TIMEOUT_MS = 8000;

const requestSchema = z
  .object({
    url: z.string().trim().min(1).max(2048),
  })
  .strict();

type FetchFormResult =
  | { ok: true; html: string }
  | { ok: false; status: number; reason: string; message: string };

async function fetchPublicGoogleFormHtml(initialUrl: string): Promise<FetchFormResult> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let response: Response;
    try {
      response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; TobDeeFormImporter/1.0; +https://tobdee.netlify.app)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'th,en;q=0.8',
        },
      });
    } catch {
      return {
        ok: false,
        status: 502,
        reason: 'upstream_timeout',
        message: 'ไม่สามารถเชื่อมต่อกับ Google Forms ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง',
      };
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return {
          ok: false,
          status: 422,
          reason: 'invalid_redirect',
          message: 'ไม่สามารถเปิดลิงก์แบบสอบถามนี้ได้ กรุณาคัดลอกลิงก์จากปุ่มแชร์ของ Google Forms',
        };
      }

      let resolved: string;
      try {
        resolved = new URL(location, currentUrl).toString();
      } catch {
        return {
          ok: false,
          status: 422,
          reason: 'invalid_redirect',
          message: 'ลิงก์ปลายทางของแบบสอบถามไม่ถูกต้อง',
        };
      }

      // Detect Google Sign-In redirect (form restricted to org or requires login)
      try {
        const nextHost = new URL(resolved).hostname.toLowerCase();
        if (nextHost === 'accounts.google.com') {
          return {
            ok: false,
            status: 422,
            reason: 'form_requires_login',
            message:
              'แบบสอบถามนี้จำกัดสิทธิ์ต้องลงชื่อเข้าใช้ Google ก่อนดู กรุณาปิดการจำกัดเฉพาะองค์กร/เปิดแชร์สาธารณะใน Google Forms แล้วลองใหม่อีกครั้ง',
          };
        }
      } catch {
        /* Handled below */
      }

      const checked = validateGoogleFormUrl(resolved);
      if (!checked.ok) {
        return {
          ok: false,
          status: 422,
          reason: 'blocked_redirect',
          message: 'ลิงก์นี้เปลี่ยนเส้นทางออกนอก Google Forms จึงไม่สามารถนำเข้าได้',
        };
      }

      currentUrl = checked.url;
      continue;
    }

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        status: 422,
        reason: 'form_not_public',
        message:
          'แบบสอบถามนี้ไม่ได้เปิดเป็นสาธารณะ กรุณาเปิดสิทธิ์ให้ทุกคนที่มีลิงก์สามารถเข้าดูได้ใน Google Forms',
      };
    }

    if (response.status === 404) {
      return {
        ok: false,
        status: 404,
        reason: 'form_not_found',
        message: 'ไม่พบแบบสอบถามตามลิงก์นี้ กรุณาตรวจสอบว่าลิงก์ถูกต้องและยังไม่ถูกลบ',
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: 502,
        reason: 'upstream_error',
        message: 'ไม่สามารถดึงข้อมูลจาก Google Forms ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง',
      };
    }

    const contentLength = Number(response.headers.get('content-length') ?? '0');
    if (contentLength > MAX_HTML_BYTES) {
      return {
        ok: false,
        status: 422,
        reason: 'form_too_large',
        message: 'ไฟล์แบบสอบถามมีขนาดใหญ่เกินกว่าที่ระบบรองรับ (สูงสุด 2 MB)',
      };
    }

    const reader = response.body?.getReader();
    if (!reader) {
      const text = await response.text();
      if (Buffer.byteLength(text, 'utf8') > MAX_HTML_BYTES) {
        return {
          ok: false,
          status: 422,
          reason: 'form_too_large',
          message: 'ไฟล์แบบสอบถามมีขนาดใหญ่เกินกว่าที่ระบบรองรับ',
        };
      }
      return { ok: true, html: text };
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > MAX_HTML_BYTES) {
          await reader.cancel();
          return {
            ok: false,
            status: 422,
            reason: 'form_too_large',
            message: 'ไฟล์แบบสอบถามมีขนาดใหญ่เกินกว่าที่ระบบรองรับ (สูงสุด 2 MB)',
          };
        }
        chunks.push(value);
      }
    } catch {
      return {
        ok: false,
        status: 502,
        reason: 'read_failed',
        message: 'อ่านข้อมูลจาก Google Forms ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
      };
    }

    const html = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
    return { ok: true, html };
  }

  return {
    ok: false,
    status: 422,
    reason: 'too_many_redirects',
    message: 'ลิงก์มีการเปลี่ยนเส้นทางหลายชั้นเกินไป กรุณาใช้ลิงก์ตรงของ Google Forms',
  };
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      message: 'กรุณาวางลิงก์ Google Forms ที่ต้องการนำเข้า',
    });
  }

  const checkedUrl = validateGoogleFormUrl(parsed.data.url);
  if (!checkedUrl.ok) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: checkedUrl.code,
      message: checkedUrl.message,
    });
  }

  const fetched = await fetchPublicGoogleFormHtml(checkedUrl.url);
  if (!fetched.ok) {
    return apiError(
      fetched.status === 404
        ? ERROR_CODES.NOT_FOUND
        : ERROR_CODES.VALIDATION_FAILED,
      fetched.status,
      {
        reason: fetched.reason,
        message: fetched.message,
      },
    );
  }

  try {
    const imported = parseGoogleFormHtml(fetched.html);
    const response = apiSuccess(imported, 200);
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  } catch (err) {
    const code = err instanceof Error ? err.message : 'PARSE_FAILED';
    if (code === 'NO_IMPORTABLE_QUESTIONS') {
      return apiError(ERROR_CODES.VALIDATION_FAILED, 422, {
        reason: 'no_importable_questions',
        message: 'ไม่พบคำถามที่สามารถนำเข้าได้ในแบบสอบถามนี้ (อาจมีเฉพาะไฟล์แนบหรือข้อความล้วน)',
      });
    }
    return apiError(ERROR_CODES.VALIDATION_FAILED, 422, {
      reason: 'parse_failed',
      message:
        'ไม่สามารถอ่านโครงสร้างแบบสอบถามจากลิงก์นี้ได้ กรุณาตรวจสอบว่าฟอร์มเปิดเป็นสาธารณะและยังเปิดรับคำตอบอยู่',
    });
  }
}
