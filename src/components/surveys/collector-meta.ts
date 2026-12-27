import {
  RESEARCH_CATEGORY_OPTIONS,
  RESEARCHER_TYPE_OPTIONS,
} from '@/modules/profiles/options';

export type SemanticTone = 'success' | 'warning' | 'info' | 'danger' | 'neutral';

export const PROJECT_STATUS_META: Record<
  string,
  { label: string; tone: SemanticTone }
> = {
  DRAFT: { label: 'ฉบับร่าง', tone: 'warning' },
  NEEDS_REVISION: { label: 'ต้องแก้ไข', tone: 'warning' },
  FUNDING_REQUIRED: { label: 'รอตั้งค่างบประมาณ', tone: 'warning' },
  DOCUMENT_REVIEW: { label: 'รอตรวจเอกสาร', tone: 'info' },
  ADMIN_REVIEW: { label: 'รอตรวจสอบ', tone: 'info' },
  PUBLISHED: { label: 'กำลังเปิดรับคำตอบ', tone: 'success' },
  PAUSED: { label: 'พักชั่วคราว', tone: 'neutral' },
  CLOSED: { label: 'ปิดรับแล้ว', tone: 'neutral' },
  COMPLETED: { label: 'เก็บข้อมูลครบแล้ว', tone: 'success' },
  REJECTED: { label: 'ไม่ผ่านการอนุมัติ', tone: 'danger' },
};

export const RESPONSE_STATUS_LABELS: Record<
  string,
  { label: string; tone: SemanticTone }
> = {
  STARTED: { label: 'กำลังตอบ', tone: 'warning' },
  SUBMITTED: { label: 'ส่งคำตอบแล้ว', tone: 'info' },
  PENDING_REVIEW: { label: 'รอตรวจสอบอัตโนมัติ', tone: 'info' },
  UNDER_REVIEW: { label: 'รอตรวจคุณภาพ', tone: 'warning' },
  APPROVED: { label: 'อนุมัติแล้ว', tone: 'success' },
  PAID: { label: 'จ่ายรางวัลแล้ว', tone: 'success' },
  REJECTED: { label: 'ไม่ผ่านเกณฑ์', tone: 'danger' },
  REJECTED_APPEALABLE: { label: 'ไม่ผ่านเกณฑ์ (เปิดอุทธรณ์)', tone: 'warning' },
  APPEAL_OPEN: { label: 'อยู่ระหว่างพิจารณาอุทธรณ์', tone: 'info' },
  REJECTED_FINAL: { label: 'ไม่ผ่านเกณฑ์ (สิ้นสุด)', tone: 'danger' },
  FLAGGED: { label: 'ต้องตรวจสอบเพิ่มเติม', tone: 'warning' },
  WITHDRAWN: { label: 'ถอนความยินยอม', tone: 'neutral' },
};

export const QUALITY_FLAG_OPTIONS = [
  {
    value: 'straight_lining',
    label: 'เลือกคำตอบซ้ำรูปแบบเดิมทุกข้อ',
  },
  {
    value: 'contradictory_answers',
    label: 'คำตอบขัดแย้งกันเองอย่างชัดเจน',
  },
  {
    value: 'speeding_extreme',
    label: 'ใช้เวลาตอบเร็วผิดปกติ',
  },
  {
    value: 'off_topic_spam',
    label: 'ข้อความคำตอบไม่ตรงประเด็นหรือไม่สื่อความหมาย',
  },
  {
    value: 'failed_screening',
    label: 'ไม่ผ่านเกณฑ์คัดกรองหรือคำถามตรวจความตั้งใจ',
  },
  {
    value: 'duplicate_pattern',
    label: 'รูปแบบคำตอบซ้ำกับรายการอื่นผิดปกติ',
  },
] as const;

export const QUALITY_FLAG_LABELS: Record<string, string> = {
  straight_lining: 'เลือกคำตอบซ้ำรูปแบบเดิมทุกข้อ',
  contradictory_answers: 'คำตอบขัดแย้งกันเองอย่างชัดเจน',
  speeding_extreme: 'ใช้เวลาตอบเร็วผิดปกติ',
  off_topic_spam: 'ข้อความคำตอบไม่ตรงประเด็นหรือไม่สื่อความหมาย',
  failed_screening: 'ไม่ผ่านเกณฑ์คัดกรองหรือคำถามตรวจความตั้งใจ',
  duplicate_pattern: 'รูปแบบคำตอบซ้ำกับรายการอื่นผิดปกติ',
  SPEEDER: 'ใช้เวลาตอบเร็วผิดปกติ',
  STRAIGHTLINING: 'เลือกคำตอบซ้ำรูปแบบเดียวกันทุกข้อ',
  GIBBERISH_TEXT: 'ข้อความไม่สื่อความหมาย',
  DUPLICATE_TEXT: 'คำตอบซ้ำกับรายการอื่น',
  ATTENTION_CHECK_FAILED: 'ไม่ผ่านข้อตรวจความตั้งใจ',
  SCREENING_MISMATCH: 'ข้อมูลคัดกรองไม่ตรงกัน',
};

export function projectStatusMeta(status: string) {
  return (
    PROJECT_STATUS_META[status] ?? {
      label: status,
      tone: 'neutral' as SemanticTone,
    }
  );
}

export function responseStatusMeta(status: string) {
  return (
    RESPONSE_STATUS_LABELS[status] ?? {
      label: status,
      tone: 'neutral' as SemanticTone,
    }
  );
}

export function qualityFlagLabel(code: string) {
  return QUALITY_FLAG_LABELS[code] ?? code;
}

const PRE_PUBLISH_STATUSES = new Set([
  'DRAFT',
  'NEEDS_REVISION',
  'FUNDING_REQUIRED',
  'DOCUMENT_REVIEW',
  'ADMIN_REVIEW',
  'REJECTED',
]);

export interface ProjectQualityStatus {
  kind: 'insufficient' | 'flagged' | 'normal';
  label: string;
  tone: SemanticTone;
  detail: string;
}

export const AUTOMATED_QUALITY_CRITERIA_COPY =
  'ระบบตรวจคุณภาพอัตโนมัติประเมินจากคำตอบที่ส่งเข้ามาจริง 3 เกณฑ์ ได้แก่ (1) ข้อตรวจความตั้งใจ/คัดกรองไม่ตรงเกณฑ์ (2) ใช้เวลาตอบเร็วผิดปกติ (ต่ำกว่า 8 วินาที หรือ 2.5 วินาที/ข้อ เมื่อมีตั้งแต่ 4 ข้อขึ้นไป) และ (3) เลือกคำตอบหรือคะแนนเดิมซ้ำทุกข้อ (ตั้งแต่ 5 ข้อขึ้นไป) หากยังไม่มีคำตอบจะแสดงเป็น “ยังไม่มีข้อมูล” หรือ “ยังประเมินไม่ได้”';

/**
 * Evaluates collector-facing quality status for a project row without ever
 * reporting "normal" when there are zero responses to inspect.
 */
export function evaluateProjectQualityStatus(input: {
  status: string;
  totalResponses: number;
  flaggedCount: number;
}): ProjectQualityStatus {
  if (input.totalResponses <= 0) {
    if (PRE_PUBLISH_STATUSES.has(input.status)) {
      return {
        kind: 'insufficient',
        label: 'ยังไม่มีข้อมูล',
        tone: 'neutral',
        detail: 'โครงการยังไม่เปิดรับคำตอบ',
      };
    }
    return {
      kind: 'insufficient',
      label: 'ยังประเมินไม่ได้',
      tone: 'neutral',
      detail: 'ยังไม่มีคำตอบส่งเข้ามาสำหรับประเมิน',
    };
  }

  if (input.flaggedCount > 0) {
    return {
      kind: 'flagged',
      label: `แจ้งเตือน ${input.flaggedCount.toLocaleString('th-TH')} รายการ`,
      tone: 'warning',
      detail: 'พบสัญญาณที่ควรตรวจสอบเพิ่มเติม',
    };
  }

  return {
    kind: 'normal',
    label: 'ผ่านเกณฑ์ปกติ',
    tone: 'success',
    detail: 'ไม่พบสัญญาณผิดปกติจากระบบตรวจอัตโนมัติ',
  };
}

export function categoryLabel(category: string) {
  return (
    RESEARCH_CATEGORY_OPTIONS.find((item) => item.value === category)?.label ??
    category
  );
}

export function researcherTypeLabel(type: string) {
  if (type === 'individual') return 'ผู้ใช้งานทั่วไป / อิสระ';
  return (
    RESEARCHER_TYPE_OPTIONS.find((item) => item.value === type)?.label ?? type
  );
}

export function formatBaht(satang: number) {
  return (
    '฿' +
    (satang / 100).toLocaleString('th-TH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function formatDurationThai(seconds: number | null | undefined) {
  if (!seconds || seconds <= 0) return '–';
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (mins === 0) return `${secs} วินาที`;
  return secs > 0 ? `${mins} นาที ${secs} วิ` : `${mins} นาที`;
}

export function formatDateTimeThai(iso: string | null | undefined) {
  if (!iso) return '–';
  return new Date(iso).toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Bangkok',
  });
}
