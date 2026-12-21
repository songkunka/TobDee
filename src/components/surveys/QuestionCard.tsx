'use client';

import { isChoice, move, newOption, types, type Question } from '@/modules/surveys/builder';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import type { useConfirmation } from './ConfirmDialog';

export type EditableQuestion = Question & { editorKey: string };

export function focusEditor(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

function OptionOrderButtons({ label, index, count, shift, remove }: {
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

export function QuestionCard({ q, index, count, active, onActivate, change, shift, duplicate, remove, ask }: {
  ask: ReturnType<typeof useConfirmation>['ask'];
  q: EditableQuestion;
  index: number;
  count: number;
  active?: boolean;
  onActivate?: () => void;
  change: (data: Partial<Question>) => void;
  shift: (delta: number) => void;
  duplicate?: () => void;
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
    change({
      question_type: type,
      options: choice ? (q.options.length ? q.options : [newOption(), newOption()]) : [],
    });
  }

  function handleDelete() {
    if (!q.text && !q.description && !q.options.length) return remove();
    ask({
      title: 'ลบ' + name + '?',
      description:
        (q.text.trim() ? '“' + q.text.trim() + '”' : name) +
        ' จะถูกลบออกจากร่างพร้อมคำอธิบายและตัวเลือกทั้งหมดของข้อนี้',
      action: 'ลบคำถาม',
      onConfirm: remove,
    });
  }

  return (
    <article
      className="sb-question"
      aria-label={name}
      data-active={active ? 'true' : undefined}
      onFocus={onActivate}
      onClick={onActivate}
    >
      <div className="sb-q-top">
        <span className="sb-index" aria-hidden="true">{index + 1}</span>
        <label className="min-w-0">
          <span className="sr-only">{name}</span>
          <textarea
            id={id}
            className="sb-q-input"
            rows={1}
            placeholder="พิมพ์คำถามของคุณที่นี่"
            maxLength={1000}
            value={q.text}
            onChange={e => change({ text: e.target.value })}
          />
        </label>
        <label className="min-w-0">
          <span className="sr-only">ประเภท{name}</span>
          <select
            className="sb-type-select"
            aria-label={'ประเภท' + name}
            value={q.question_type}
            disabled={advanced}
            onChange={e => switchType(e.target.value as Question['question_type'])}
          >
            {Object.entries(types).map(([key, text]) => (
              <option value={key} key={key}>{text}</option>
            ))}
          </select>
        </label>
      </div>

      {advanced && <p className="td-muted">ข้อนี้มีการตั้งค่าพิเศษ จึงคงประเภทเดิมไว้</p>}

      <label className="min-w-0">
        <span className="sr-only">คำอธิบาย{name}</span>
        <input
          className="sb-q-desc"
          placeholder="คำอธิบายเพิ่มเติมสำหรับข้อนี้ (ไม่บังคับ)"
          maxLength={500}
          value={q.description}
          onChange={e => change({ description: e.target.value })}
        />
      </label>

      {isChoice(q.question_type) ? (
        <fieldset className="sb-choices">
          <legend>
            {q.question_type === 'single_choice' ? 'เลือกได้หนึ่งข้อ' : 'เลือกได้หลายข้อ'} · อย่างน้อย 2 ตัวเลือก
          </legend>
          {q.options.map((opt, i) => {
            const optionName = 'ตัวเลือกที่ ' + (i + 1);
            return (
              <div key={opt.value} className="sb-option">
                <span className="sb-option-marker" aria-hidden="true">
                  {q.question_type === 'single_choice' ? '○' : '□'}
                </span>
                <label className="min-w-0">
                  <span className="sr-only">{optionName} ของ{name}</span>
                  <input
                    id={id + '-' + i}
                    value={opt.label}
                    maxLength={200}
                    placeholder={optionName}
                    onChange={e =>
                      change({
                        options: q.options.map((o, j) =>
                          j === i ? { ...o, label: e.target.value } : o,
                        ),
                      })
                    }
                  />
                </label>
                <OptionOrderButtons
                  label={optionName + ' ของ' + name}
                  index={i}
                  count={q.options.length}
                  shift={delta => {
                    change({ options: move(q.options, i, delta) });
                    focusEditor(id + '-' + (i + delta));
                  }}
                  remove={() => {
                    change({ options: q.options.filter((_, j) => i !== j) });
                    focusEditor(
                      q.options.length === 1
                        ? id + '-add'
                        : id + '-' + Math.min(i, q.options.length - 2),
                    );
                  }}
                />
              </div>
            );
          })}
          <button
            type="button"
            className="sb-add-option"
            id={id + '-add'}
            disabled={q.options.length >= 50}
            onClick={() => {
              change({ options: [...q.options, newOption()] });
              focusEditor(id + '-' + q.options.length);
            }}
          >
            + เพิ่มตัวเลือก
          </button>
        </fieldset>
      ) : q.question_type === 'short_text' ? (
        <div className="gf-type-preview" aria-hidden="true">คำตอบข้อความสั้นของผู้ตอบ…</div>
      ) : q.question_type === 'long_text' ? (
        <div className="gf-type-preview" aria-hidden="true">พื้นที่พิมพ์คำตอบแบบย่อหน้ายาว…</div>
      ) : q.question_type === 'yes_no' ? (
        <div className="gf-preview-chips" aria-hidden="true">
          <span className="gf-preview-chip">○ ใช่</span>
          <span className="gf-preview-chip">○ ไม่ใช่</span>
        </div>
      ) : q.question_type === 'rating' ? (
        <div className="gf-preview-rating" aria-hidden="true">
          {[1, 2, 3, 4, 5].map(n => (
            <span key={n}>{n}</span>
          ))}
        </div>
      ) : q.question_type === 'number' ? (
        <div className="gf-type-preview" aria-hidden="true">ช่องกรอกตัวเลข (เช่น 0 – 100)</div>
      ) : (
        <div className="gf-type-preview" aria-hidden="true">ตัวเลือกวันที่ (วว / ดด / ปปปป)</div>
      )}

      <div className="sb-foot">
        <div className="sb-order">
          <button
            type="button"
            aria-label={'เลื่อน' + name + 'ขึ้น'}
            title="เลื่อนขึ้น"
            disabled={index === 0}
            onClick={() => shift(-1)}
          >
            ↑
          </button>
          <button
            type="button"
            aria-label={'เลื่อน' + name + 'ลง'}
            title="เลื่อนลง"
            disabled={index === count - 1}
            onClick={() => shift(1)}
          >
            ↓
          </button>
        </div>

        {duplicate && (
          <button
            type="button"
            className="sb-foot-btn"
            aria-label={'ทำสำเนา' + name}
            title="ทำสำเนาข้อนี้"
            onClick={duplicate}
          >
            <Icon name="duplicate" size={16} />
            <span>ทำสำเนา</span>
          </button>
        )}

        <button
          type="button"
          className="sb-foot-btn sb-foot-btn-danger"
          aria-label={'ลบ' + name}
          title="ลบคำถามข้อนี้"
          onClick={handleDelete}
        >
          <Icon name="trash" size={16} />
          <span>ลบ</span>
        </button>

        <span className="sb-foot-divider" aria-hidden="true" />

        <label className="sb-toggle">
          <span>บังคับตอบ</span>
          <input
            type="checkbox"
            checked={q.is_required}
            onChange={e => change({ is_required: e.target.checked })}
          />
        </label>
      </div>
    </article>
  );
}
