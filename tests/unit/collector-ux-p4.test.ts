import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

(globalThis as { React?: typeof React }).React = React;

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('@/components/brand/DeeDee', () => ({
  DeeDee: () => React.createElement('span', { 'data-testid': 'deedee' }),
}));

import { AnswerField } from '@/components/surveys/AnswerField';
import { SurveyPreview } from '@/components/surveys/SurveyPreview';
import {
  evaluateProjectQualityStatus,
  AUTOMATED_QUALITY_CRITERIA_COPY,
} from '@/components/surveys/collector-meta';
import { CollectorAnalyticsClient } from '@/components/surveys/CollectorAnalyticsClient';
import { ProjectAnalyticsClient } from '@/components/surveys/ProjectAnalyticsClient';
import { ProjectResponsesClient } from '@/components/surveys/ProjectResponsesClient';
import ProjectResponsesLoading from '@/app/(app)/my-surveys/[id]/responses/loading';
import ProjectResponsesError from '@/app/(app)/my-surveys/[id]/responses/error';

describe('Prompt 4 — Survey builder preview, analytics quality, and responses loading/retry', () => {
  it('reserves clear-button slot height in AnswerField for optional single-choice questions', () => {
    const optionalSingle = {
      id: 'q1',
      text: 'คุณสะดวกช่วงเวลาใด',
      description: '',
      question_type: 'single_choice' as const,
      is_required: false,
      question_options: [
        { id: 'opt1', label: 'เช้า' },
        { id: 'opt2', label: 'เย็น' },
      ],
    };

    const emptyHtml = renderToStaticMarkup(
      React.createElement(AnswerField, {
        q: optionalSingle,
        value: '',
        change: () => {},
      }),
    );
    expect(emptyHtml).toContain('data-clear-slot="reserved"');
    expect(emptyHtml).toContain('min-h-11');
    expect(emptyHtml).not.toContain('ล้างคำตอบ');

    const selectedHtml = renderToStaticMarkup(
      React.createElement(AnswerField, {
        q: optionalSingle,
        value: 'opt1',
        change: () => {},
      }),
    );
    expect(selectedHtml).toContain('data-clear-slot="reserved"');
    expect(selectedHtml).toContain('ล้างคำตอบ');

    const requiredSingle = { ...optionalSingle, id: 'q2', is_required: true };
    const reqHtml = renderToStaticMarkup(
      React.createElement(AnswerField, {
        q: requiredSingle,
        value: 'opt1',
        change: () => {},
      }),
    );
    expect(reqHtml).not.toContain('data-clear-slot="reserved"');
    expect(reqHtml).not.toContain('ล้างคำตอบ');
  });

  it('renders SurveyPreview with reserved clear slot and check button', () => {
    const html = renderToStaticMarkup(
      React.createElement(SurveyPreview, {
        title: 'แบบสอบถามตัวอย่าง',
        description: 'รายละเอียดสั้น',
        draft: {
          consent_version: '1.0',
          consent_content_snapshot: 'ข้อความขอความยินยอม',
          estimated_minutes: 3,
          sections: [
            {
              title: 'ส่วนที่ 1',
              description: '',
              sort_order: 0,
              questions: [
                {
                  question_type: 'single_choice' as const,
                  text: 'เลือกตัวเลือก',
                  description: '',
                  is_required: false,
                  is_screening: false,
                  randomize_options: false,
                  config_json: {},
                  sort_order: 0,
                  options: [
                    { label: 'ก', value: 'a', sort_order: 0 },
                    { label: 'ข', value: 'b', sort_order: 1 },
                  ],
                },
              ],
            },
          ],
        },
      }),
    );

    expect(html).toContain('data-clear-slot="reserved"');
    expect(html).toContain('ตรวจคำตอบตัวอย่าง');
  });

  it('evaluates project quality status accurately without reporting normal on 0 responses', () => {
    const draftEmpty = evaluateProjectQualityStatus({
      status: 'DRAFT',
      totalResponses: 0,
      flaggedCount: 0,
    });
    expect(draftEmpty.kind).toBe('insufficient');
    expect(draftEmpty.label).toBe('ยังไม่มีข้อมูล');
    expect(draftEmpty.tone).toBe('neutral');

    const publishedEmpty = evaluateProjectQualityStatus({
      status: 'PUBLISHED',
      totalResponses: 0,
      flaggedCount: 0,
    });
    expect(publishedEmpty.kind).toBe('insufficient');
    expect(publishedEmpty.label).toBe('ยังประเมินไม่ได้');
    expect(publishedEmpty.tone).toBe('neutral');

    const flagged = evaluateProjectQualityStatus({
      status: 'PUBLISHED',
      totalResponses: 12,
      flaggedCount: 2,
    });
    expect(flagged.kind).toBe('flagged');
    expect(flagged.label).toContain('แจ้งเตือน 2 รายการ');
    expect(flagged.tone).toBe('warning');

    const normal = evaluateProjectQualityStatus({
      status: 'PUBLISHED',
      totalResponses: 12,
      flaggedCount: 0,
    });
    expect(normal.kind).toBe('normal');
    expect(normal.label).toBe('ผ่านเกณฑ์ปกติ');
    expect(normal.tone).toBe('success');
  });

  it('renders draft 0-response project in CollectorAnalyticsClient as ยังไม่มีข้อมูล with InfoTip', () => {
    const html = renderToStaticMarkup(
      React.createElement(CollectorAnalyticsClient, {
        projects: [
          {
            id: 'p-draft',
            title: 'โครงการฉบับร่างทดสอบ',
            categoryLabel: 'วิจัยการตลาด',
            status: 'DRAFT',
            totalResponses: 0,
            approvedResponses: 0,
            flaggedCount: 0,
            averageDurationSeconds: 0,
            quotaTarget: 0,
            quotaFilled: 0,
          },
          {
            id: 'p-live-empty',
            title: 'โครงการเปิดรับยังไม่มีคำตอบ',
            categoryLabel: 'วิชาการ',
            status: 'PUBLISHED',
            totalResponses: 0,
            approvedResponses: 0,
            flaggedCount: 0,
            averageDurationSeconds: 0,
            quotaTarget: 50,
            quotaFilled: 0,
          },
        ],
      }),
    );

    expect(html).toContain('ยังไม่มีข้อมูล');
    expect(html).toContain('ยังประเมินไม่ได้');
    expect(html).toContain('ยังไม่มีคำตอบสำหรับประเมิน');
    expect(html).not.toContain('>ปกติ<');
    expect(html).toContain('อธิบายเกณฑ์ประเมินคุณภาพข้อมูล');
    expect(html).toContain('ดูคำตอบ');
    expect(AUTOMATED_QUALITY_CRITERIA_COPY).toContain('2.5 วินาที/ข้อ');
  });

  it('does not claim ไม่พบสัญญาณผิดปกติ in ProjectAnalyticsClient when responses are empty', () => {
    const html = renderToStaticMarkup(
      React.createElement(ProjectAnalyticsClient, {
        project: {
          id: 'p-1',
          title: 'แบบสอบถามฉบับร่าง',
          category: 'academic',
          institution_name: null,
          status: 'DRAFT',
        },
        questions: [],
        responses: [],
        quotaTarget: 0,
        quotaFilled: 0,
      }),
    );

    expect(html).toContain('ยังไม่มีข้อมูล');
    expect(html).toContain('ยังไม่มีคำตอบสำหรับประเมินคุณภาพ');
    expect(html).not.toContain('ไม่พบสัญญาณผิดปกติ');
  });

  it('renders loading skeleton and error/retry states for project responses', () => {
    const errorHtml = renderToStaticMarkup(
      React.createElement(ProjectResponsesClient, {
        project: {
          id: 'p-1',
          title: 'โครงการทดสอบ',
          category: 'academic',
          institution_name: null,
          status: 'PUBLISHED',
        },
        questions: [],
        responses: [],
        initialLoadError: 'ไม่สามารถโหลดรายการคำตอบได้ในขณะนี้',
      }),
    );
    expect(errorHtml).toContain('โหลดรายการคำตอบไม่สำเร็จ');
    expect(errorHtml).toContain('ลองโหลดใหม่');

    const routeLoadingHtml = renderToStaticMarkup(
      React.createElement(ProjectResponsesLoading),
    );
    expect(routeLoadingHtml).toContain('aria-busy="true"');
    expect(routeLoadingHtml).toContain('กำลังโหลดคำตอบที่ได้รับ');
    expect(routeLoadingHtml.replace(/<[^>]+>/g, ' ')).not.toMatch(/\d+%/);

    const routeErrorHtml = renderToStaticMarkup(
      React.createElement(ProjectResponsesError, {
        error: new Error('network failed'),
        reset: () => {},
      }),
    );
    expect(routeErrorHtml).toContain('โหลดหน้าคำตอบไม่สำเร็จ');
    expect(routeErrorHtml).toContain('ลองโหลดใหม่');
  });
});
