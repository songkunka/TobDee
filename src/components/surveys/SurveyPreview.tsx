'use client';

import { useState } from 'react';
import { AnswerField } from './AnswerField';
import { invalidAnswer, type Answers, type Question } from '@/modules/surveys/response-flow';
import type { Draft } from '@/modules/surveys/builder';

export function SurveyPreview({ draft }: { draft: Draft }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [checked, setChecked] = useState(false);
  const sections = draft.sections.map((s, i) => ({
    ...s, questions: s.questions.map((q, j): Question => ({
      ...q, id: i + '-' + j, text: q.text || 'ยังไม่ได้เขียนคำถาม',
      question_options: q.options.map((o, k) => ({ id: o.value, label: o.label || 'ตัวเลือก ' + (k + 1) })),
    })),
  }));
  const questions = sections.flatMap(s => s.questions);
  const missing = questions.filter(q => invalidAnswer(q, answers[q.id])).length;
  return (
    <div className="td-form space-y-5">
      <div className="td-panel space-y-2">
        <h2>มุมผู้ตอบ</h2>
        <p>ลองกรอกคำตอบได้โดยไม่ส่งข้อมูล ไม่จองโควตา และไม่รับรางวัล</p>
        <p className="td-muted">เวลาประมาณ {draft.estimated_minutes || '–'} นาที · {questions.length} ข้อ</p>
        <h3>ข้อความขอความยินยอม</h3>
        <p className="whitespace-pre-wrap">{draft.consent_content_snapshot || 'ยังไม่มีข้อความขอความยินยอม'}</p>
      </div>
      {sections.map((section, i) => (
        <section key={i} className="space-y-4">
          <h2>{section.title}</h2>
          {section.description && <p className="whitespace-pre-wrap">{section.description}</p>}
          {section.questions.map((q, j) => (
            <div className="td-panel" key={q.id}>
              <fieldset>
                <legend>{j+1}. {q.text} · {q.is_required ? 'จำเป็น' : 'ข้ามได้'}</legend>
                <p className="td-muted mb-3">{q.description}</p>
                <AnswerField q={q} value={answers[q.id]}
                  change={value => setAnswers(old => ({ ...old, [q.id]: value }))} />
                {checked && invalidAnswer(q, answers[q.id]) && <p className="sb-error">กรุณาตรวจคำตอบข้อนี้</p>}
              </fieldset>
            </div>
          ))}
        </section>
      ))}
      <button type="button" className="td-outline" disabled={!questions.length} onClick={() => setChecked(true)}>
        ตรวจคำตอบตัวอย่าง
      </button>
      <p role="status">{checked && (missing ? 'กรุณาตรวจอีก ' + missing + ' ข้อ' : 'ตอบครบแล้ว · ไม่มีการส่งข้อมูล')}</p>
    </div>
  );
}
