'use client';

import { isChoice, move, newOption, types, type Question } from '@/modules/surveys/builder';
import type { useConfirmation } from './ConfirmDialog';

export type EditableQuestion = Question & { editorKey: string };

export function focusEditor(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

function OrderButtons({ label, index, count, shift, remove }: {
  label: string; index: number; count: number; shift: (delta: number) => void; remove: () => void;
}) {
  return (
    <div className="sb-order">
      <button type="button" aria-label={'เลื่อน' + label + 'ขึ้น'} disabled={index === 0}
        onClick={() => shift(-1)}>↑</button>
      <button type="button" aria-label={'เลื่อน' + label + 'ลง'} disabled={index === count - 1}
        onClick={() => shift(1)}>↓</button>
      <button type="button" className="sb-remove" aria-label={'ลบ' + label} onClick={remove}>ลบ</button>
    </div>
  );
}

export function QuestionCard({ q, index, count, change, shift, remove, ask }: {
  ask: ReturnType<typeof useConfirmation>['ask'];
  q: EditableQuestion; index: number; count: number;
  change: (data: Partial<Question>) => void;
  shift: (delta: number) => void;
  remove: () => void;
}) {
  const name = 'คำถามที่ ' + (index + 1);
  const id = q.editorKey;
  const advanced = q.is_screening || q.randomize_options || Object.keys(q.config_json).length > 0;
  function switchType(type: Question['question_type']) {
    const choice = isChoice(type);
    if (!choice && q.options.some(o => o.label.trim())) {
      ask({
        title: 'เปลี่ยนประเภท' + name + '?',
        description: 'เมื่อเปลี่ยนเป็น “' + types[type] + '” ตัวเลือกเดิมทั้งหมดของข้อนี้จะถูกลบออกจากร่าง',
        action: 'เปลี่ยนประเภท',
        onConfirm: () => change({ question_type: type, options: [] }),
      });
      return;
    }
    change({ question_type: type, options: choice ? (q.options.length ? q.options : [newOption(), newOption()]) : [] });
  }

  return (
    <article className="td-panel sb-question" aria-label={name}>
      <div className="td-row">
        <h3><span className="sb-index">{index + 1}</span> คำถาม</h3>
        <OrderButtons label={name} index={index} count={count} shift={shift} remove={() => {
          if (!q.text && !q.description && !q.options.length) return remove();
          ask({
            title: 'ลบ' + name + '?',
            description: (q.text.trim() ? '“' + q.text.trim() + '”' : name) + ' จะถูกลบออกจากร่างพร้อมคำอธิบายและตัวเลือกทั้งหมดของข้อนี้',
            action: 'ลบคำถาม',
            onConfirm: remove,
          });
        }} />
      </div>
      <div className="sb-line">
        <label className="td-field">
          <span className="sr-only">{name}</span>
          <textarea id={id} rows={2} placeholder="พิมพ์คำถามของคุณ" maxLength={1000} value={q.text}
            onChange={e => change({ text: e.target.value })} />
        </label>
        <label className="td-field">
          <span className="sr-only">ประเภท{name}</span>
          <select aria-label={"ประเภท" + name} value={q.question_type} disabled={advanced}
            onChange={e => switchType(e.target.value as Question['question_type'])}>
            {Object.entries(types).map(([key, text]) => <option value={key} key={key}>{text}</option>)}
          </select>
        </label>
      </div>
      {advanced && <p className="td-muted">ข้อนี้มีการตั้งค่าพิเศษ จึงคงประเภทเดิมไว้</p>}
      <label className="td-field">
        <span className="sr-only">คำอธิบาย{name}</span>
        <input placeholder="คำอธิบายเพิ่มเติม (ไม่บังคับ)" maxLength={500} value={q.description}
          onChange={e => change({ description: e.target.value })} />
      </label>
      {isChoice(q.question_type) && (
        <fieldset className="space-y-2">
          <legend>{q.question_type === 'single_choice' ? 'เลือกได้หนึ่งข้อ' : 'เลือกได้หลายข้อ'} · อย่างน้อย 2 ตัวเลือก</legend>
          {q.options.map((opt, i) => {
            const optionName = 'ตัวเลือกที่ ' + (i + 1);
            return (
              <div key={opt.value} className="sb-option">
                <span aria-hidden="true">{q.question_type === 'single_choice' ? '○' : '□'}</span>
                <label className="td-field">
                  <span className="sr-only">{optionName} ของ{name}</span>
                  <input id={id + '-' + i} value={opt.label} maxLength={200} placeholder={optionName}
                    onChange={e => change({ options: q.options.map((o, j) =>
                      j === i ? { ...o, label: e.target.value } : o) })} />
                </label>
                <OrderButtons label={optionName + ' ของ' + name} index={i} count={q.options.length}
                  shift={delta => {
                    change({ options: move(q.options, i, delta) });
                    focusEditor(id + '-' + (i + delta));
                  }}
                  remove={() => {
                    change({ options: q.options.filter((_, j) => i !== j) });
                    focusEditor(q.options.length === 1 ? id + '-add' : id + '-' + Math.min(i, q.options.length - 2));
                  }} />
              </div>
            );
          })}
          <button type="button" className="td-link" id={id + '-add'} disabled={q.options.length >= 50}
            onClick={() => {
              change({ options: [...q.options, newOption()] });
              focusEditor(id + '-' + q.options.length);
            }}>+ เพิ่มตัวเลือก</button>
        </fieldset>
      )}
      <div className="sb-foot">
        <label>
          <input type="checkbox" checked={q.is_required} onChange={e => change({ is_required: e.target.checked })} />
          บังคับตอบ
        </label>
      </div>
    </article>
  );
}
