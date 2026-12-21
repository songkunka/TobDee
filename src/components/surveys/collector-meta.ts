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
  UNDER_REVIEW: { label: 'รอตรวจคุณภาพ', tone: 'info' },
  APPROVED: { label: 'อนุมัติแล้ว', tone: 'success' },
  PAID: { label: 'จ่ายรางวัลแล้ว', tone: 'success' },
  REJECTED: { label: 'ไม่ผ่านเกณฑ์', tone: 'danger' },
  FLAGGED: { label: 'ต้องตรวจสอบเพิ่มเติม', tone: 'warning' },
  WITHDRAWN: { label: 'ถอนความยินยอม', tone: 'neutral' },
};

export const QUALITY_FLAG_LABELS: Record<string, string> = {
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
