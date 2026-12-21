import { describe, expect, it } from 'vitest';
import { timeline } from '@/components/history/timeline';
import type { HistoryItem } from '@/components/history/HistoryClient';

const now = Date.parse('2026-12-31T17:01:00Z');
const base: HistoryItem = {
  id: 'a', survey_id: 'survey', status: 'APPROVED',
  started_at: '2026-12-31T16:59:00Z', submitted_at: null, rejected_notified_at: null,
  appeal_deadline_at: null, reward_satang_snapshot: 2000,
  surveys: { id: 'survey', research_projects: { id: 'project', title: 'Coffee', category: 'food' } },
};

describe('response timeline', () => {
  it('uses submission time across midnight in Bangkok and falls back to start time', () => {
    const items = [
      { ...base, status: 'STARTED' },
      { ...base, id: 'b', submitted_at: '2026-12-31T17:00:00Z' },
      { ...base, id: 'c', submitted_at: '2026-12-31T17:00:30Z' },
    ];
    const { days } = timeline(items, now, 'all', '');
    expect([...days.keys()]).toEqual(['2027-01-01', '2026-12-31']);
    const [today, yesterday] = [...days.values()];
    expect(today.heading).toBe('วันนี้');
    expect(today.rows.map(row => row.item.id)).toEqual(['c', 'b']);
    expect(today.rows[1].clock).toBe('00:00');
    expect(yesterday.heading).toBe('เมื่อวาน');
    expect(yesterday.rows[0].clock).toBe('23:59');
  });

  it('counts only matches and excludes expired appeals from the appeal filter', () => {
    const appeal = { ...base, status: 'REJECTED_APPEALABLE' };
    const items = [base, { ...base, surveys: null },
      { ...appeal, appeal_deadline_at: new Date(now + 1).toISOString() },
      { ...appeal, appeal_deadline_at: new Date(now).toISOString() },
      { ...base, status: 'UNDER_REVIEW' }];
    const { days, counts } = timeline(items, now, 'appeal', ' COFFEE ');
    expect(counts).toEqual({ all: 4, approved: 1, pending: 1, appeal: 1, other: 1 });
    expect([...days.values()][0].rows).toHaveLength(1);
    expect(timeline(items, now + 1, 'appeal', '').days.size).toBe(0);
  });
});
