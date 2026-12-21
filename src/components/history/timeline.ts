import type { HistoryItem } from './HistoryClient';

const zone = { timeZone: 'Asia/Bangkok' };
const key = new Intl.DateTimeFormat('sv-SE', zone);
const weekday = new Intl.DateTimeFormat('th-TH', { ...zone, weekday: 'long' });
const date = new Intl.DateTimeFormat('th-TH', { ...zone, day: 'numeric', month: 'short', year: 'numeric' });
const time = new Intl.DateTimeFormat('th-TH', { ...zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function localDateTime(value: string) {
  const stamp = Date.parse(value);
  return date.format(stamp) + ' เวลา ' + time.format(stamp) + ' น.';
}

export const filters = {
  all: 'ทั้งหมด', approved: 'ผ่านแล้ว', pending: 'รอตรวจสอบ', appeal: 'อุทธรณ์ได้', other: 'สถานะอื่น',
};
export type Filter = keyof typeof filters;

function progress(item: HistoryItem, now: number): { group: Exclude<Filter, 'all'>; label: string } {
  switch (item.status) {
    case 'APPROVED': return { group: 'approved', label: 'ผ่านแล้ว' };
    case 'SUBMITTED':
    case 'PENDING_REVIEW': return { group: 'pending', label: 'รอตรวจสอบ' };
    case 'UNDER_REVIEW': return { group: 'pending', label: 'กำลังตรวจสอบ' };
    case 'APPEAL_OPEN': return { group: 'pending', label: 'รอผลอุทธรณ์' };
    case 'REJECTED_APPEALABLE':
      if (!item.appeal_deadline_at) return { group: 'other', label: 'รอแจ้งผล' };
      return Date.parse(item.appeal_deadline_at) > now
        ? { group: 'appeal', label: 'อุทธรณ์ได้' }
        : { group: 'other', label: 'หมดเขตอุทธรณ์' };
    case 'REJECTED_FINAL': return { group: 'other', label: 'ไม่ผ่าน' };
    case 'STARTED': return { group: 'other', label: 'เริ่มทำแล้ว' };
    case 'EXPIRED': return { group: 'other', label: 'หมดเวลา' };
    case 'WITHDRAWN': return { group: 'other', label: 'ถอนแล้ว' };
    default: return { group: 'other', label: item.status };
  }
}

function timelineRow(item: HistoryItem, now: number) {
  const stamp = Date.parse(item.submitted_at ?? item.started_at);
  const project = item.surveys?.research_projects;
  return {
    item, stamp, title: project?.title ?? 'แบบสอบถาม', category: project?.category,
    clock: time.format(stamp), ...progress(item, now),
  };
}

type Day = { heading: string; date: string; rows: ReturnType<typeof timelineRow>[] };

export function timeline(history: HistoryItem[], now: number, filter: Filter, query: string) {
  const days = new Map<string, Day>();
  const today = key.format(now);
  const yesterday = key.format(now - 86400000);
  const term = query.trim().toLowerCase();
  const counts = { all: 0, approved: 0, pending: 0, appeal: 0, other: 0 };
  const rows = history.map(item => timelineRow(item, now)).sort((a, b) => b.stamp - a.stamp);
  for (const row of rows) {
    if (!row.title.toLowerCase().includes(term)) continue;
    counts.all++;
    counts[row.group]++;
    if (filter !== 'all' && filter !== row.group) continue;
    const day = key.format(row.stamp);
    if (!days.has(day)) days.set(day, {
      heading: day === today ? 'วันนี้' : day === yesterday ? 'เมื่อวาน' : weekday.format(row.stamp),
      date: date.format(row.stamp), rows: [],
    });
    days.get(day)!.rows.push(row);
  }
  return { counts, days };
}
