import {
  editorKey,
  normalize,
  type Draft,
  type Option,
  type Question,
  type Section,
} from './builder';
import { surveyDraftUpdateSchema } from './schemas';

export const ALLOWED_GOOGLE_FORM_HOSTS = new Set([
  'docs.google.com',
  'forms.gle',
]);

export const DEFAULT_IMPORT_CONSENT =
  'ข้อมูลจากแบบสอบถามนี้จัดเก็บในรูปแบบนามแฝงเพื่อการวิเคราะห์เท่านั้น คุณสามารถถอนความยินยอมได้ก่อนส่งคำตอบ';

export interface GoogleFormImportReport {
  totalSections: number;
  totalQuestions: number;
  estimatedMinutes: number;
  converted: string[];
  skipped: string[];
  warnings: string[];
}

export interface ImportedGoogleForm {
  title: string;
  description: string;
  draft: Draft;
  report: GoogleFormImportReport;
}

export type UrlValidationResult =
  | { ok: true; url: string }
  | { ok: false; code: 'INVALID_URL' | 'UNSUPPORTED_HOST' | 'NOT_A_GOOGLE_FORM'; message: string };

/**
 * Strictly validates that a user-supplied or redirect URL points only to a
 * public Google Forms endpoint on `docs.google.com` or `forms.gle` over HTTPS.
 * Automatically rewrites `/edit` URLs to `/viewform` for convenience.
 */
export function validateGoogleFormUrl(rawInput: string): UrlValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 2048) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'กรุณาวางลิงก์ Google Forms ที่ถูกต้อง',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'รูปแบบลิงก์ไม่ถูกต้อง กรุณาวาง URL ที่ขึ้นต้นด้วย https://',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'รองรับเฉพาะลิงก์ https:// เท่านั้น',
    };
  }

  if (parsed.username || parsed.password || parsed.port) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'รูปแบบลิงก์ไม่รองรับ',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_GOOGLE_FORM_HOSTS.has(host)) {
    return {
      ok: false,
      code: 'UNSUPPORTED_HOST',
      message: 'รองรับเฉพาะลิงก์จาก Google Forms (docs.google.com/forms หรือ forms.gle) เท่านั้น',
    };
  }

  if (host === 'docs.google.com') {
    if (!parsed.pathname.startsWith('/forms/')) {
      return {
        ok: false,
        code: 'NOT_A_GOOGLE_FORM',
        message: 'ลิงก์นี้ไม่ใช่หน้าแบบสอบถาม Google Forms (ต้องเป็น docs.google.com/forms/...)',
      };
    }

    // Rewrite editor links `/forms/d/<id>/edit` -> `/forms/d/<id>/viewform`
    const normalizedPath = parsed.pathname.replace(/\/edit\/?$/i, '/viewform');
    parsed.pathname = normalizedPath;
    parsed.hash = '';
  } else {
    // forms.gle/<short-code>
    if (!/^\/[A-Za-z0-9_-]{4,64}\/?$/.test(parsed.pathname)) {
      return {
        ok: false,
        code: 'NOT_A_GOOGLE_FORM',
        message: 'ลิงก์สั้น forms.gle ไม่สมบูรณ์ กรุณาคัดลอกลิงก์แบบสอบถามมาอีกครั้ง',
      };
    }
    parsed.hash = '';
  }

  return { ok: true, url: parsed.toString() };
}

/**
 * Extracts a balanced JSON array literal starting at the first `[` on or after
 * `fromIndex`, correctly ignoring brackets inside quoted JSON strings.
 */
export function extractBalancedJsonArray(
  source: string,
  fromIndex: number,
): string | null {
  const start = source.indexOf('[', fromIndex);
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(start, i + 1);
      }
    }
  }

  return null;
}

/**
 * Extracts and JSON-parses `FB_PUBLIC_LOAD_DATA_` from a Google Forms viewform HTML page.
 */
export function extractGoogleFormPayload(html: string): unknown[] | null {
  const marker = 'FB_PUBLIC_LOAD_DATA_';
  const idx = html.indexOf(marker);
  if (idx < 0) return null;

  const eqIdx = html.indexOf('=', idx + marker.length);
  if (eqIdx < 0) return null;

  const jsonSlice = extractBalancedJsonArray(html, eqIdx + 1);
  if (!jsonSlice) return null;

  try {
    const parsed: unknown = JSON.parse(jsonSlice);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function extractFallbackTitle(html: string): string {
  const ogMatch = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(html);
  if (ogMatch?.[1]) return cleanText(ogMatch[1], 200);
  const titleMatch = /<title[^>]*>([^<]+)<\/title>/i.exec(html);
  if (titleMatch?.[1]) {
    return cleanText(titleMatch[1].replace(/\s*-\s*Google Forms\s*$/i, ''), 200);
  }
  return '';
}

function buildUniqueOptions(rawOptions: unknown): { options: Option[]; hadDuplicates: boolean; truncated: boolean } {
  if (!Array.isArray(rawOptions)) {
    return { options: [], hadDuplicates: false, truncated: false };
  }

  const seen = new Set<string>();
  const options: Option[] = [];
  let hadDuplicates = false;
  let truncated = false;

  for (const row of rawOptions) {
    if (!Array.isArray(row)) continue;
    const isOtherOption = row[4] === 1 && cleanText(row[0], 200) === '';
    const label = isOtherOption ? 'อื่น ๆ' : cleanText(row[0], 200);
    if (!label) continue;

    if (seen.has(label)) {
      hadDuplicates = true;
      continue;
    }
    if (options.length >= 50) {
      truncated = true;
      break;
    }

    seen.add(label);
    options.push({
      label,
      value: editorKey(),
      sort_order: options.length,
    });
  }

  return { options, hadDuplicates, truncated };
}

function hasNumberValidation(entry: unknown[]): boolean {
  const validations = entry[4];
  if (!Array.isArray(validations)) return false;
  return validations.some((rule) => Array.isArray(rule) && rule[0] === 1);
}

const SKIPPED_TYPE_NAMES: Record<number, string> = {
  10: 'เวลา (Time)',
  11: 'รูปภาพประกอบ',
  12: 'วิดีโอประกอบ',
  13: 'อัปโหลดไฟล์ (File upload)',
};

/**
 * Converts a parsed `FB_PUBLIC_LOAD_DATA_` payload into a schema-compliant
 * TobDee `Draft` plus a transparent human-readable import report.
 */
export function parseGoogleFormData(
  payload: unknown[],
  fallbackTitle = '',
): ImportedGoogleForm {
  const formBody = Array.isArray(payload[1]) ? payload[1] : null;
  if (!formBody) {
    throw new Error('INVALID_GOOGLE_FORM_STRUCTURE');
  }

  const rawTitle =
    cleanText(formBody[8], 200) ||
    cleanText(payload[3], 200) ||
    cleanText(fallbackTitle, 200) ||
    'แบบสอบถามที่นำเข้าจาก Google Forms';

  const description = cleanText(formBody[0], 2000);
  const rawItems = Array.isArray(formBody[1]) ? formBody[1] : [];

  const converted: string[] = [];
  const skipped: string[] = [];
  const warnings: string[] = [];

  const sections: Section[] = [
    {
      title: 'ส่วนที่ 1 · คำถามหลัก',
      description: '',
      sort_order: 0,
      questions: [],
    },
  ];
  let currentSection = sections[0];
  let sectionCapWarned = false;
  let questionCapWarned = false;

  const pushQuestion = (q: Question) => {
    if (currentSection.questions.length >= 100) {
      if (!questionCapWarned) {
        warnings.push('บางส่วนมีคำถามเกิน 100 ข้อ ระบบนำเข้าเฉพาะ 100 ข้อแรกของส่วนนั้น');
        questionCapWarned = true;
      }
      return;
    }
    currentSection.questions.push(q);
  };

  for (const item of rawItems) {
    if (!Array.isArray(item)) continue;
    const itemTitle = cleanText(item[1], 1000);
    const itemDesc = cleanText(item[2], 500);
    const itemType = typeof item[3] === 'number' ? item[3] : -1;
    const entries = Array.isArray(item[4]) ? item[4] : [];

    // Type 8: Section / Page break
    if (itemType === 8) {
      // If first section has no questions yet and no custom title, rename it instead of leaving an empty section
      if (sections.length === 1 && currentSection.questions.length === 0) {
        currentSection.title = itemTitle ? itemTitle.slice(0, 200) : 'ส่วนที่ 1 · คำถามหลัก';
        currentSection.description = cleanText(item[2], 1000);
        continue;
      }

      if (sections.length >= 20) {
        if (!sectionCapWarned) {
          warnings.push('แบบสอบถามมีมากกว่า 20 ส่วน ระบบนำคำถามส่วนที่เหลือรวมไว้ในส่วนที่ 20');
          sectionCapWarned = true;
        }
        continue;
      }

      const nextSection: Section = {
        title: itemTitle ? itemTitle.slice(0, 200) : `ส่วนที่ ${sections.length + 1}`,
        description: cleanText(item[2], 1000),
        sort_order: sections.length,
        questions: [],
      };
      sections.push(nextSection);
      currentSection = nextSection;
      continue;
    }

    // Type 6: Title and description block (not a question)
    if (itemType === 6) {
      if (itemTitle) {
        skipped.push(`ข้ามบล็อกข้อความ "${itemTitle.slice(0, 60)}" (ไม่ใช่คำถาม)`);
      }
      continue;
    }

    // Unsupported media / time / file upload types
    if (itemType in SKIPPED_TYPE_NAMES) {
      const label = itemTitle ? `"${itemTitle.slice(0, 60)}"` : 'ไม่ระบุชื่อ';
      skipped.push(`ข้ามข้อ ${label} (${SKIPPED_TYPE_NAMES[itemType]}) เนื่องจากยังไม่รองรับ`);
      continue;
    }

    // Type 7: Multiple choice grid or Checkbox grid -> expand rows into individual questions
    if (itemType === 7) {
      let expandedCount = 0;
      for (const rawRow of entries) {
        if (!Array.isArray(rawRow)) continue;
        const rowLabelArr = Array.isArray(rawRow[3]) ? rawRow[3] : [];
        const rowLabel = cleanText(rowLabelArr[0], 300);
        const isCheckboxGrid = Array.isArray(rawRow[11]) && rawRow[11][0] === 1;
        const isRequired = rawRow[2] === 1;
        const { options, hadDuplicates, truncated } = buildUniqueOptions(rawRow[1]);

        const combinedText = cleanText(
          itemTitle && rowLabel ? `${itemTitle} — ${rowLabel}` : itemTitle || rowLabel,
          1000,
        );
        if (!combinedText) continue;

        if (hadDuplicates) {
          warnings.push(`ลบตัวเลือกที่ซ้ำกันในข้อ "${combinedText.slice(0, 50)}"`);
        }
        if (truncated) {
          warnings.push(`จำกัดตัวเลือกไม่เกิน 50 ข้อใน "${combinedText.slice(0, 50)}"`);
        }

        if (options.length < 2) {
          pushQuestion({
            question_type: 'short_text',
            text: combinedText,
            description: itemDesc,
            is_required: isRequired,
            is_screening: false,
            randomize_options: false,
            config_json: {},
            sort_order: 0,
            options: [],
          });
          warnings.push(`ข้อ "${combinedText.slice(0, 50)}" มีตัวเลือกน้อยกว่า 2 จึงแปลงเป็นข้อความสั้น`);
        } else {
          pushQuestion({
            question_type: isCheckboxGrid ? 'multiple_choice' : 'single_choice',
            text: combinedText,
            description: itemDesc,
            is_required: isRequired,
            is_screening: false,
            randomize_options: false,
            config_json: {},
            sort_order: 0,
            options,
          });
        }
        expandedCount += 1;
      }

      if (expandedCount > 0) {
        converted.push(
          `แตกตารางคำถาม "${(itemTitle || 'ตารางตัวเลือก').slice(0, 50)}" ออกเป็น ${expandedCount} ข้อย่อย`,
        );
      }
      continue;
    }

    const entry = Array.isArray(entries[0]) ? entries[0] : null;
    if (!entry) continue;

    const text = itemTitle || 'คำถามที่นำเข้า';
    const isRequired = entry[2] === 1;

    // Type 0: Short answer (or number if numeric validation)
    if (itemType === 0) {
      const isNumber = hasNumberValidation(entry);
      pushQuestion({
        question_type: isNumber ? 'number' : 'short_text',
        text,
        description: itemDesc,
        is_required: isRequired,
        is_screening: false,
        randomize_options: false,
        config_json: {},
        sort_order: 0,
        options: [],
      });
      continue;
    }

    // Type 1: Paragraph
    if (itemType === 1) {
      pushQuestion({
        question_type: 'long_text',
        text,
        description: itemDesc,
        is_required: isRequired,
        is_screening: false,
        randomize_options: false,
        config_json: {},
        sort_order: 0,
        options: [],
      });
      continue;
    }

    // Type 2 (Multiple choice), Type 3 (Dropdown), Type 4 (Checkboxes)
    if (itemType === 2 || itemType === 3 || itemType === 4) {
      const { options, hadDuplicates, truncated } = buildUniqueOptions(entry[1]);
      if (hadDuplicates) {
        warnings.push(`ลบตัวเลือกที่ซ้ำกันในข้อ "${text.slice(0, 50)}"`);
      }
      if (truncated) {
        warnings.push(`จำกัดตัวเลือกไม่เกิน 50 ข้อใน "${text.slice(0, 50)}"`);
      }

      if (options.length < 2) {
        pushQuestion({
          question_type: 'short_text',
          text,
          description: itemDesc,
          is_required: isRequired,
          is_screening: false,
          randomize_options: false,
          config_json: {},
          sort_order: 0,
          options: [],
        });
        warnings.push(`ข้อ "${text.slice(0, 50)}" มีตัวเลือกน้อยกว่า 2 จึงแปลงเป็นข้อความสั้น`);
      } else {
        pushQuestion({
          question_type: itemType === 4 ? 'multiple_choice' : 'single_choice',
          text,
          description: itemDesc,
          is_required: isRequired,
          is_screening: false,
          randomize_options: false,
          config_json: {},
          sort_order: 0,
          options,
        });
      }
      continue;
    }

    // Type 5: Linear scale
    if (itemType === 5) {
      const { options: scaleOptions } = buildUniqueOptions(entry[1]);
      const endpoints = Array.isArray(entry[3]) ? entry[3] : [];
      const lowLabel = cleanText(endpoints[0], 100);
      const highLabel = cleanText(endpoints[1], 100);

      const scaleValues = scaleOptions.map((o) => o.label);
      const isStandardFiveScale =
        scaleValues.length === 5 &&
        scaleValues[0] === '1' &&
        scaleValues[4] === '5';

      const scaleHintParts: string[] = [];
      if (lowLabel && scaleValues[0]) scaleHintParts.push(`${scaleValues[0]} = ${lowLabel}`);
      if (highLabel && scaleValues[scaleValues.length - 1]) {
        scaleHintParts.push(`${scaleValues[scaleValues.length - 1]} = ${highLabel}`);
      }
      const scaleNote = scaleHintParts.join(', ');
      const mergedDesc = cleanText(
        [itemDesc, scaleNote].filter(Boolean).join(' · '),
        500,
      );

      if (isStandardFiveScale) {
        pushQuestion({
          question_type: 'rating',
          text,
          description: mergedDesc,
          is_required: isRequired,
          is_screening: false,
          randomize_options: false,
          config_json: {},
          sort_order: 0,
          options: [],
        });
      } else if (scaleOptions.length >= 2) {
        const labeledOptions = scaleOptions.map((opt, idx) => {
          if (idx === 0 && lowLabel) {
            return { ...opt, label: cleanText(`${opt.label} (${lowLabel})`, 200) };
          }
          if (idx === scaleOptions.length - 1 && highLabel) {
            return { ...opt, label: cleanText(`${opt.label} (${highLabel})`, 200) };
          }
          return opt;
        });
        pushQuestion({
          question_type: 'single_choice',
          text,
          description: itemDesc,
          is_required: isRequired,
          is_screening: false,
          randomize_options: false,
          config_json: {},
          sort_order: 0,
          options: labeledOptions,
        });
        converted.push(
          `แปลงสเกล (${scaleValues[0]}–${scaleValues[scaleValues.length - 1]}) ในข้อ "${text.slice(0, 50)}" เป็นเลือกหนึ่งข้อเพื่อคงช่วงคะแนนเดิม`,
        );
      } else {
        pushQuestion({
          question_type: 'rating',
          text,
          description: mergedDesc,
          is_required: isRequired,
          is_screening: false,
          randomize_options: false,
          config_json: {},
          sort_order: 0,
          options: [],
        });
      }
      continue;
    }

    // Type 9: Date
    if (itemType === 9) {
      pushQuestion({
        question_type: 'date',
        text,
        description: itemDesc,
        is_required: isRequired,
        is_screening: false,
        randomize_options: false,
        config_json: {},
        sort_order: 0,
        options: [],
      });
      continue;
    }

    skipped.push(`ข้ามข้อ "${text.slice(0, 60)}" (ชนิดคำถามรหัส ${itemType} ยังไม่รองรับ)`);
  }

  // Remove empty trailing/intermediate sections if we have at least one non-empty section
  const nonEmptySections = sections.filter((s) => s.questions.length > 0);
  const finalSections = nonEmptySections.length > 0 ? nonEmptySections : sections.slice(0, 1);
  const totalQuestions = finalSections.reduce((sum, s) => sum + s.questions.length, 0);

  if (totalQuestions === 0) {
    throw new Error('NO_IMPORTABLE_QUESTIONS');
  }

  const estimatedMinutes = Math.max(1, Math.min(180, Math.ceil(totalQuestions / 3)));

  const normalizedDraft = normalize({
    consent_version: '1.0',
    consent_content_snapshot: DEFAULT_IMPORT_CONSENT,
    estimated_minutes: estimatedMinutes,
    sections: finalSections,
  });

  const validated = surveyDraftUpdateSchema.parse(normalizedDraft);

  return {
    title: rawTitle.length >= 3 ? rawTitle : `${rawTitle} (นำเข้า)`,
    description,
    draft: validated,
    report: {
      totalSections: validated.sections.length,
      totalQuestions,
      estimatedMinutes,
      converted,
      skipped,
      warnings,
    },
  };
}

/**
 * Convenience entry point: extracts payload from HTML and parses into TobDee Draft.
 */
export function parseGoogleFormHtml(html: string): ImportedGoogleForm {
  const payload = extractGoogleFormPayload(html);
  if (!payload) {
    throw new Error('GOOGLE_FORM_DATA_NOT_FOUND');
  }
  return parseGoogleFormData(payload, extractFallbackTitle(html));
}
