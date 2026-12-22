import { z } from 'zod';
import { surveyDraftUpdateSchema } from './schemas';

export const types = {
  short_text: 'ข้อความสั้น', long_text: 'ข้อความยาว',
  single_choice: 'เลือกหนึ่งข้อ', multiple_choice: 'เลือกหลายข้อ',
  yes_no: 'ใช่ / ไม่ใช่', number: 'ตัวเลข', date: 'วันที่', rating: 'คะแนน',
};

export type Draft = z.infer<typeof surveyDraftUpdateSchema>;
export type Section = Draft['sections'][number];
export type Question = Section['questions'][number];
export type Option = Question['options'][number];
export type Version = {
  id: string; version_number: number; updated_at: string; is_locked: boolean; status: string;
};
export type EditorData = {
  title: string;
  version: Version | null;
  draft: Draft;
};

export const saveSchema = surveyDraftUpdateSchema.extend({
  base: z.object({ id: z.string().uuid(), updated_at: z.string().datetime({ offset: true }) }).nullable(),
});

export function isChoice(type: Question['question_type']) {
  return type === 'single_choice' || type === 'multiple_choice';
}

// Works on a phone opening a local development server over HTTP as well as HTTPS.
export function editorKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
}

export function newOption(): Option {
  return { label: '', value: editorKey(), sort_order: 0 };
}

export function newQuestion(): Question {
  return {
    question_type: 'short_text', text: '', description: '', is_required: false,
    is_screening: false, randomize_options: false, config_json: {}, sort_order: 0, options: [],
  };
}

export function move<T>(items: T[], index: number, delta: number) {
  const next = index + delta;
  if (next < 0 || next >= items.length || index < 0 || index >= items.length) return items;
  const result = [...items];
  result.splice(next, 0, ...result.splice(index, 1));
  return result;
}

export function normalize(draft: Draft): Draft {
  return {
    ...draft,
    sections: draft.sections.map((section, i) => ({
      ...section, sort_order: i,
      questions: section.questions.map((question, j) => ({
        ...question, sort_order: j,
        options: question.options.map((option, k) => ({ ...option, sort_order: k })),
      })),
    })),
  };
}

export function problem(draft: Draft): string | null {
  if (!Number.isInteger(draft.estimated_minutes) || draft.estimated_minutes < 1 || draft.estimated_minutes > 180)
    return 'กรุณาระบุเวลาเป็นจำนวนเต็ม 1 ถึง 180 นาที';
  if (!draft.consent_version.trim()) return 'กรุณาระบุฉบับความยินยอม';
  for (const [i, section] of draft.sections.entries()) {
    if (!section.title.trim()) return 'กรุณาตั้งชื่อส่วนที่ ' + (i + 1);
    for (const [j, q] of section.questions.entries()) {
      const at = 'ส่วนที่ ' + (i + 1) + ' ข้อ ' + (j + 1);
      if (!q.text.trim()) return at + ' ยังไม่มีคำถาม';
      if (isChoice(q.question_type)) {
        if (q.options.length < 2 || q.options.some(o => !o.label.trim()))
          return at + ' กรุณากรอกตัวเลือกให้ครบอย่างน้อย 2 ตัวเลือก';
        if (new Set(q.options.map(o => o.label.trim())).size !== q.options.length ||
            new Set(q.options.map(o => o.value)).size !== q.options.length)
          return at + ' มีตัวเลือกซ้ำกัน';
      }
      if (q.is_screening && (isChoice(q.question_type) || q.question_type === 'yes_no')) {
        const expected = Array.isArray(q.config_json?.expected_option_values)
          ? q.config_json.expected_option_values
          : [];
        if (expected.length === 0) {
          return at + ' กรุณากำหนดคำตอบที่ถูกต้องสำหรับข้อตรวจความตั้งใจ';
        }
      }
    }
  }
  return surveyDraftUpdateSchema.safeParse(draft).success ? null : 'กรุณาตรวจความยาวข้อความและจำนวนข้อ';
}

type StoredQuestion = Omit<Question, 'options'> & { question_options: Option[] };
type StoredSection = Omit<Section, 'questions'> & { questions: StoredQuestion[] };
export type StoredVersion = Version & Pick<Draft, 'estimated_minutes' | 'consent_version' | 'consent_content_snapshot'> &
  { survey_sections: StoredSection[] };

function ordered<T extends { sort_order: number }>(items: T[]) {
  return [...items].sort((a,b) => a.sort_order - b.sort_order);
}

export function editorData(title: string, row: StoredVersion | null): EditorData {
  const sections = ordered(row?.survey_sections ?? []).map(section => ({
    ...section,
    questions: ordered(section.questions).map(({ question_options, ...question }) => ({
      ...question, options: ordered(question_options),
    })),
  }));
  return {
    title,
    version: row && { id: row.id, updated_at: row.updated_at, version_number: row.version_number,
      status: row.status, is_locked: row.is_locked },
    draft: {
      consent_version: row?.consent_version ?? '1.0',
      consent_content_snapshot: row?.consent_content_snapshot ?? '',
      estimated_minutes: row?.estimated_minutes ?? 5,
      sections: sections.length ? sections : [{ title: 'คำถาม', description: '', sort_order: 0, questions: [] }],
    },
  };
}
