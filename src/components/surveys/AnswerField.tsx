'use client';

import { choices, type Question } from '@/modules/surveys/response-flow';

export function AnswerField({ q, value, change }: { q: Question; value?: string | string[]; change: (v: string | string[]) => void }) {
  const multi = q.question_type === 'multiple_choice';
  const selected = Array.isArray(value) ? value : [];
  const props = { value: typeof value === 'string' ? value : '', 'aria-label': q.text, maxLength: 5000 };
  if (choices(q).length) return (
    <div>
      {choices(q).map(o => (
        <label key={o.id} className="flex min-h-11 items-center gap-3">
          <input type={multi ? 'checkbox' : 'radio'} name={q.id}
            checked={multi ? selected.includes(o.id) : value === o.id}
            onChange={e => change(!multi ? o.id : e.target.checked
              ? [...selected, o.id] : selected.filter(id => id !== o.id))} />
          {o.label}
        </label>
      ))}
      {!q.is_required && !multi && value && <button type="button" className="td-link" onClick={() => change('')}>ล้างคำตอบ</button>}
    </div>
  );
  return <div className="td-field">
    {q.question_type === 'long_text'
      ? <textarea {...props} onChange={e => change(e.target.value)} />
      : <input {...props} type={q.question_type === 'date' ? 'date' :
        q.question_type === 'short_text' ? 'text' : 'number'} step="any" onChange={e => change(e.target.value)} />}
  </div>;
}
