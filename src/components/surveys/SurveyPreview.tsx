'use client';

import React, { useState } from 'react';
import { AnswerField } from './AnswerField';
import { invalidAnswer, type Answers, type Question } from '@/modules/surveys/response-flow';
import type { Draft } from '@/modules/surveys/builder';

export function SurveyPreview({
  title,
  description,
  draft,
}: {
  title?: string;
  description?: string;
  draft: Draft;
}) {
  const [answers, setAnswers] = useState<Answers>({});
  const [checked, setChecked] = useState(false);
  const sections = draft.sections.map((s, i) => ({
    ...s,
    questions: s.questions.map(
      (q, j): Question => ({
        ...q,
        id: i + '-' + j,
        text: q.text || 'ยังไม่ได้เขียนคำถาม',
        question_options: q.options.map((o, k) => ({
          id: o.value,
          label: o.label || 'ตัวเลือก ' + (k + 1),
        })),
      }),
    ),
  }));
  const questions = sections.flatMap((s) => s.questions);
  const missing = questions.filter((q) => invalidAnswer(q, answers[q.id])).length;

  return (
    <div className="td-form space-y-5">
      <div className="gf-header-card">
        <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--td-emerald)' }}>
          มุมมองผู้ตอบแบบสอบถาม
        </span>
        <h2 style={{ fontSize: '1.45rem', margin: 0 }}>{title || 'แบบสอบถาม'}</h2>
        {description && <p className="td-muted whitespace-pre-wrap">{description}</p>}
        <p className="td-muted">
          เวลาประมาณ {draft.estimated_minutes || '–'} นาที · {questions.length} ข้อ · กรอกเพื่อตรวจลำดับคำถามได้โดยไม่ส่งข้อมูล
        </p>
        <div
          style={{
            marginTop: 6,
            padding: '12px 14px',
            borderRadius: 12,
            background: 'var(--td-canvas)',
            border: '1px solid var(--td-line)',
          }}
        >
          <h3 style={{ fontSize: 13.5, margin: '0 0 4px' }}>ข้อความขอความยินยอม</h3>
          <p className="whitespace-pre-wrap td-muted" style={{ fontSize: 13.5 }}>
            {draft.consent_content_snapshot || 'ยังไม่มีข้อความขอความยินยอม'}
          </p>
        </div>
      </div>

      {sections.map((section, i) => (
        <section key={i} className="space-y-4">
          <div className="td-row">
            <h2>{section.title}</h2>
            <span className="td-muted">{section.questions.length} ข้อ</span>
          </div>
          {section.description && (
            <p className="whitespace-pre-wrap td-muted">{section.description}</p>
          )}
          {section.questions.map((q, j) => (
            <div className="td-panel" key={q.id}>
              <fieldset>
                <legend>
                  {j + 1}. {q.text} · {q.is_required ? 'จำเป็น' : 'ข้ามได้'}
                </legend>
                {q.description && <p className="td-muted mb-3">{q.description}</p>}
                <AnswerField
                  q={q}
                  value={answers[q.id]}
                  change={(value) => setAnswers((old) => ({ ...old, [q.id]: value }))}
                />
                {checked && invalidAnswer(q, answers[q.id]) && (
                  <p className="sb-error">กรุณาตรวจคำตอบข้อนี้</p>
                )}
              </fieldset>
            </div>
          ))}
        </section>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="sb-btn-outline"
          disabled={!questions.length}
          onClick={() => setChecked(true)}
        >
          ตรวจคำตอบตัวอย่าง
        </button>
        <p role="status" className="td-muted min-h-6 flex items-center">
          {checked &&
            (missing
              ? 'กรุณาตรวจอีก ' + missing + ' ข้อ'
              : 'ตอบครบแล้ว · ไม่มีการส่งข้อมูล')}
        </p>
      </div>
    </div>
  );
}
