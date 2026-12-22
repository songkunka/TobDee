import { describe, expect, it } from 'vitest';
import {
  deterministicShuffleOptions,
  evaluateAutomatedResponseQuality,
  extractExpectedOptionValues,
  type QualityCheckQuestion,
} from '@/modules/quality/auto-check';
import {
  aggregateQuestionAnalytics,
  type AnalyticsQuestionInput,
  type AnalyticsResponseInput,
} from '@/modules/surveys/analytics';
import { formatRelativeThaiTime } from '@/modules/notifications/service';
import { problem, type Draft } from '@/modules/surveys/builder';
import { activeProjectIdOf, areaOf } from '@/lib/workspace';
import { computeTooltipPosition } from '@/components/ui/tooltip-position';

describe('Group 1 · Automated Quality Checks & Deterministic Shuffle', () => {
  it('shuffles options deterministically per seed and differs across seeds', () => {
    const opts = [
      { id: '1', label: 'A' },
      { id: '2', label: 'B' },
      { id: '3', label: 'C' },
      { id: '4', label: 'D' },
      { id: '5', label: 'E' },
    ];
    const run1 = deterministicShuffleOptions(opts, 'resp-1:q-1');
    const run2 = deterministicShuffleOptions(opts, 'resp-1:q-1');
    expect(run1).toEqual(run2);
    expect(run1.map((o) => o.id).sort()).toEqual(['1', '2', '3', '4', '5']);

    // Different respondent seeds should produce at least one distinct ordering across 5 seeds
    const orderings = new Set(
      ['resp-1:q-1', 'resp-2:q-1', 'resp-3:q-1', 'resp-4:q-1', 'resp-5:q-1'].map(
        (seed) => deterministicShuffleOptions(opts, seed).map((o) => o.id).join(','),
      ),
    );
    expect(orderings.size).toBeGreaterThan(1);
  });

  it('extracts deduplicated expected_option_values safely', () => {
    expect(extractExpectedOptionValues(null)).toEqual([]);
    expect(extractExpectedOptionValues({})).toEqual([]);
    expect(
      extractExpectedOptionValues({
        expected_option_values: ['opt-a', 'opt-a', '', 123, 'opt-b'],
      }),
    ).toEqual(['opt-a', 'opt-b']);
  });

  it('scores clean responses at 100 with zero flags', () => {
    const questions: QualityCheckQuestion[] = [
      {
        id: 'q1',
        question_type: 'single_choice',
        is_screening: true,
        config_json: { expected_option_values: ['v-blue'] },
        options: [
          { id: 'o1', value: 'v-red' },
          { id: 'o2', value: 'v-blue' },
          { id: 'o3', value: 'v-green' },
        ],
      },
      {
        id: 'q2',
        question_type: 'rating',
        is_screening: false,
        options: [],
      },
      {
        id: 'q3',
        question_type: 'rating',
        is_screening: false,
        options: [],
      },
      {
        id: 'q4',
        question_type: 'short_text',
        is_screening: false,
        options: [],
      },
    ];

    const result = evaluateAutomatedResponseQuality({
      questions,
      answers: { q1: 'o2', q2: '5', q3: '3', q4: 'ใช้งานง่ายดีครับ' },
      durationSeconds: 45,
    });

    expect(result.qualityScore).toBe(100);
    expect(result.flags).toEqual([]);
  });

  it('flags failed_screening on single_choice, yes_no, and multiple_choice mismatches', () => {
    const questions: QualityCheckQuestion[] = [
      {
        id: 'q-single',
        question_type: 'single_choice',
        is_screening: true,
        config_json: { expected_option_values: ['v-target'] },
        options: [
          { id: 'o1', value: 'v-other' },
          { id: 'o2', value: 'v-target' },
        ],
      },
      {
        id: 'q-multi',
        question_type: 'multiple_choice',
        is_screening: true,
        config_json: { expected_option_values: ['v-a', 'v-b'] },
        options: [
          { id: 'm1', value: 'v-a' },
          { id: 'm2', value: 'v-b' },
          { id: 'm3', value: 'v-c' },
        ],
      },
      {
        id: 'q-yn',
        question_type: 'yes_no',
        is_screening: true,
        config_json: { expected_option_values: ['yes'] },
        options: [],
      },
    ];

    // All correct -> 100
    const pass = evaluateAutomatedResponseQuality({
      questions,
      answers: { 'q-single': 'o2', 'q-multi': ['m2', 'm1'], 'q-yn': 'yes' },
      durationSeconds: 30,
    });
    expect(pass.qualityScore).toBe(100);
    expect(pass.flags).toHaveLength(0);

    // Partial mismatch -> flagged
    const fail = evaluateAutomatedResponseQuality({
      questions,
      answers: { 'q-single': 'o1', 'q-multi': ['m1'], 'q-yn': 'no' },
      durationSeconds: 30,
    });
    expect(fail.qualityScore).toBe(50);
    expect(fail.flags).toHaveLength(1);
    expect(fail.flags[0]?.reasonCode).toBe('failed_screening');
    expect(fail.flags[0]?.details.failedCount).toBe(3);
  });

  it('flags extreme speeding on surveys with >= 4 questions', () => {
    const questions: QualityCheckQuestion[] = Array.from({ length: 6 }, (_, i) => ({
      id: `q${i}`,
      question_type: 'short_text',
      is_screening: false,
      options: [],
    }));
    // min expected = max(8, ceil(6 * 2.5)) = 15s
    const fast = evaluateAutomatedResponseQuality({
      questions,
      answers: { q0: 'a', q1: 'b', q2: 'c', q3: 'd', q4: 'e', q5: 'f' },
      durationSeconds: 7,
    });
    expect(fast.qualityScore).toBe(65);
    expect(fast.flags.map((f) => f.reasonCode)).toEqual(['speeding_extreme']);
  });

  it('flags straight-lining across >= 5 identical ratings or choice positions', () => {
    const questions: QualityCheckQuestion[] = Array.from({ length: 5 }, (_, i) => ({
      id: `r${i}`,
      question_type: 'rating',
      is_screening: false,
      options: [],
    }));

    const straight = evaluateAutomatedResponseQuality({
      questions,
      answers: { r0: '5', r1: '5', r2: '5', r3: '5', r4: '5' },
      durationSeconds: 60,
    });
    expect(straight.qualityScore).toBe(70);
    expect(straight.flags.map((f) => f.reasonCode)).toEqual(['straight_lining']);

    const varied = evaluateAutomatedResponseQuality({
      questions,
      answers: { r0: '5', r1: '4', r2: '5', r3: '3', r4: '5' },
      durationSeconds: 60,
    });
    expect(varied.qualityScore).toBe(100);
    expect(varied.flags).toEqual([]);
  });
});

describe('Group 1 · Per-Question Analytics Aggregation', () => {
  const questions: AnalyticsQuestionInput[] = [
    {
      id: 'q-choice',
      sectionTitle: 'ตอนที่ 1',
      text: 'คุณใช้บริการบ่อยแค่ไหน',
      questionType: 'single_choice',
      isRequired: true,
      isScreening: false,
      options: [
        { id: 'opt-1', label: 'ทุกวัน', value: 'daily' },
        { id: 'opt-2', label: 'สัปดาห์ละครั้ง', value: 'weekly' },
      ],
    },
    {
      id: 'q-multi',
      sectionTitle: 'ตอนที่ 1',
      text: 'ช่องทางที่ใช้งาน',
      questionType: 'multiple_choice',
      isRequired: false,
      isScreening: false,
      options: [
        { id: 'm-1', label: 'มือถือ', value: 'mobile' },
        { id: 'm-2', label: 'คอมพิวเตอร์', value: 'desktop' },
      ],
    },
    {
      id: 'q-yn',
      sectionTitle: 'ตอนที่ 1',
      text: 'เคยแนะนำเพื่อนหรือไม่',
      questionType: 'yes_no',
      isRequired: true,
      isScreening: true,
      options: [],
    },
    {
      id: 'q-rating',
      sectionTitle: 'ตอนที่ 2',
      text: 'ความพึงพอใจโดยรวม',
      questionType: 'rating',
      isRequired: true,
      isScreening: false,
      options: [],
    },
    {
      id: 'q-num',
      sectionTitle: 'ตอนที่ 2',
      text: 'ค่าใช้จ่ายเฉลี่ยต่อเดือน',
      questionType: 'number',
      isRequired: false,
      isScreening: false,
      options: [],
    },
    {
      id: 'q-text',
      sectionTitle: 'ตอนที่ 2',
      text: 'ข้อเสนอแนะเพิ่มเติม',
      questionType: 'long_text',
      isRequired: false,
      isScreening: false,
      options: [],
    },
  ];

  const responses: AnalyticsResponseInput[] = [
    {
      id: 'r1',
      status: 'APPROVED',
      durationSeconds: 40,
      qualityScore: 100,
      answers: [
        { questionId: 'q-choice', value: 'opt-1' },
        { questionId: 'q-multi', value: ['m-1', 'm-2'] },
        { questionId: 'q-yn', value: 'yes' },
        { questionId: 'q-rating', value: '5' },
        { questionId: 'q-num', value: 100 },
        { questionId: 'q-text', value: 'ดีมากครับ' },
      ],
    },
    {
      id: 'r2',
      status: 'SUBMITTED',
      durationSeconds: 50,
      qualityScore: 100,
      answers: [
        { questionId: 'q-choice', value: 'daily' },
        { questionId: 'q-multi', value: ['mobile'] },
        { questionId: 'q-yn', value: 'no' },
        { questionId: 'q-rating', value: '3' },
        { questionId: 'q-num', value: 200 },
        { questionId: 'q-text', value: '   ' },
      ],
    },
    {
      id: 'r3',
      status: 'APPROVED',
      durationSeconds: 60,
      qualityScore: 100,
      answers: [
        { questionId: 'q-choice', value: 'opt-2' },
        { questionId: 'q-yn', value: 'yes' },
        { questionId: 'q-rating', value: '4' },
        { questionId: 'q-num', value: 600 },
        { questionId: 'q-text', value: 'เพิ่มตัวเลือกสีเข้มหน่อย' },
      ],
    },
  ];

  it('aggregates choices, ratings, numbers, and open text accurately', () => {
    const out = aggregateQuestionAnalytics(questions, responses);
    expect(out).toHaveLength(6);

    // Single choice resolves both option id and option value
    expect(out[0].answeredCount).toBe(3);
    expect(out[0].choiceRows).toEqual([
      { key: 'opt-1', label: 'ทุกวัน', count: 2, percent: 66.7 },
      { key: 'opt-2', label: 'สัปดาห์ละครั้ง', count: 1, percent: 33.3 },
    ]);

    // Multiple choice counts respondent picks against answered respondents
    expect(out[1].answeredCount).toBe(2);
    expect(out[1].skippedCount).toBe(1);
    expect(out[1].choiceRows).toEqual([
      { key: 'm-1', label: 'มือถือ', count: 2, percent: 100 },
      { key: 'm-2', label: 'คอมพิวเตอร์', count: 1, percent: 50 },
    ]);

    // Yes / No
    expect(out[2].choiceRows).toEqual([
      { key: 'yes', label: 'ใช่', count: 2, percent: 66.7 },
      { key: 'no', label: 'ไม่ใช่', count: 1, percent: 33.3 },
    ]);

    // Rating: [3, 4, 5] -> avg 4, median 4
    expect(out[3].ratingSummary?.average).toBe(4);
    expect(out[3].ratingSummary?.median).toBe(4);
    expect(out[3].ratingSummary?.distribution[0]).toEqual({
      score: 5,
      count: 1,
      percent: 33.3,
    });

    // Number: [100, 200, 600] -> min 100, avg 300, median 200, max 600
    expect(out[4].numberSummary).toEqual({
      min: 100,
      average: 300,
      median: 200,
      max: 600,
    });

    // Open text skips blank whitespace entry
    expect(out[5].answeredCount).toBe(2);
    expect(out[5].skippedCount).toBe(1);
    expect(out[5].textEntries).toEqual(['ดีมากครับ', 'เพิ่มตัวเลือกสีเข้มหน่อย']);
  });
});

describe('Group 1 · Builder Screening Validation & Notification Timestamps', () => {
  it('requires expected_option_values when is_screening is enabled on choice/yes_no questions', () => {
    const baseDraft: Draft = {
      consent_version: '1.0',
      consent_content_snapshot: 'ยินยอมเข้าร่วม',
      estimated_minutes: 5,
      sections: [
        {
          title: 'ส่วนที่ 1',
          description: '',
          sort_order: 0,
          questions: [
            {
              question_type: 'single_choice',
              text: 'ข้อตรวจความตั้งใจ: กรุณาเลือกคำตอบว่า "ใช่"',
              description: '',
              is_required: true,
              is_screening: true,
              randomize_options: true,
              config_json: {},
              sort_order: 0,
              options: [
                { label: 'ใช่', value: 'v-yes', sort_order: 0 },
                { label: 'ไม่ใช่', value: 'v-no', sort_order: 1 },
              ],
            },
          ],
        },
      ],
    };

    expect(problem(baseDraft)).toContain('กรุณากำหนดคำตอบที่ถูกต้องสำหรับข้อตรวจความตั้งใจ');

    const fixedDraft: Draft = {
      ...baseDraft,
      sections: [
        {
          ...baseDraft.sections[0],
          questions: [
            {
              ...baseDraft.sections[0].questions[0],
              config_json: { expected_option_values: ['v-yes'] },
            },
          ],
        },
      ],
    };
    expect(problem(fixedDraft)).toBeNull();
  });

  it('formats relative Thai timestamps cleanly', () => {
    const now = Date.parse('2026-12-22T10:00:00.000Z');
    expect(formatRelativeThaiTime('2026-12-22T09:59:40.000Z', now)).toBe('เมื่อสักครู่');
    expect(formatRelativeThaiTime('2026-12-22T09:45:00.000Z', now)).toBe('15 นาทีที่แล้ว');
    expect(formatRelativeThaiTime('2026-12-22T07:00:00.000Z', now)).toBe('3 ชม. ที่แล้ว');
    expect(formatRelativeThaiTime('2026-12-20T10:00:00.000Z', now)).toBe('2 วันที่แล้ว');
    expect(formatRelativeThaiTime('invalid-date', now)).toBe('');
  });

  it('recognizes /my-surveys/[id]/analytics as a collector project route', () => {
    expect(activeProjectIdOf('/my-surveys/proj_123/analytics')).toBe('proj_123');
    expect(areaOf('/my-surveys/proj_123/analytics')).toBe('collect');
    expect(activeProjectIdOf('/my-surveys/analytics')).toBeNull();
    expect(areaOf('/my-surveys/analytics')).toBe('collect');
  });

  it('flips tooltip downward when near top edge and clamps inside narrow viewports', () => {
    // Near top of viewport (like KPI cards below header) -> flips below trigger
    const nearTop = computeTooltipPosition({
      trigger: { top: 72, bottom: 91, left: 980, right: 999, width: 19, height: 19 },
      popover: { width: 296, height: 120 },
      viewport: { width: 1280, height: 800 },
      align: 'end',
    });
    expect(nearTop.placement).toBe('bottom');
    expect(nearTop.top).toBe(101);
    expect(nearTop.left).toBeGreaterThanOrEqual(12);
    expect(nearTop.left + 296).toBeLessThanOrEqual(1280 - 12);

    // Plenty of room above -> opens above trigger
    const midScreen = computeTooltipPosition({
      trigger: { top: 400, bottom: 419, left: 500, right: 519, width: 19, height: 19 },
      popover: { width: 280, height: 110 },
      viewport: { width: 1280, height: 800 },
      align: 'center',
    });
    expect(midScreen.placement).toBe('top');
    expect(midScreen.top).toBe(280);

    // Narrow mobile screen near right edge -> clamps cleanly inside [12, vw - 12]
    const mobileRight = computeTooltipPosition({
      trigger: { top: 68, bottom: 87, left: 325, right: 344, width: 19, height: 19 },
      popover: { width: 296, height: 130 },
      viewport: { width: 360, height: 640 },
      align: 'center',
    });
    expect(mobileRight.placement).toBe('bottom');
    expect(mobileRight.left).toBe(52);
    expect(mobileRight.left + 296).toBeLessThanOrEqual(348);
    expect(mobileRight.arrowX).toBeGreaterThanOrEqual(14);
    expect(mobileRight.arrowX).toBeLessThanOrEqual(282);
  });
});
