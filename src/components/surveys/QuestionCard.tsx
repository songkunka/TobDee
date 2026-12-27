'use client';

import { isChoice, move, newOption, types, type Question } from '@/modules/surveys/builder';
import { extractExpectedOptionValues } from '@/modules/quality/auto-check';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { InfoTip } from '@/components/ui/InfoTip';
import { AutoGrowTextarea } from '@/components/ui/AutoGrowTextarea';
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
  const hasUnknownConfig = Object.keys(q.config_json ?? {}).some(
    (k) => k !== 'expected_option_values',
  );
  const supportsRandomize = isChoice(q.question_type);
  const supportsScreening = isChoice(q.question_type) || q.question_type === 'yes_no';
  const expectedValues = extractExpectedOptionValues(q.config_json);

  const screeningCandidates =
    q.question_type === 'yes_no'
      ? [
          { value: 'yes', label: 'ใช่' },
          { value: 'no', label: 'ไม่ใช่' },
        ]
      : q.options.map((o, idx) => ({
          value: o.value,
          label: o.label.trim() || `ตัวเลือกที่ ${idx + 1}`,
        }));

  function updateExpectedValues(nextValues: string[]) {
    const rest = { ...(q.config_json ?? {}) };
    if (nextValues.length > 0) {
      rest.expected_option_values = nextValues;
    } else {
      delete rest.expected_option_values;
    }
    change({ config_json: rest });
  }

  function toggleScreening(enabled: boolean) {
    if (!enabled) {
      const rest = { ...(q.config_json ?? {}) };
      delete rest.expected_option_values;
      change({ is_screening: false, config_json: rest });
      return;
    }
    const defaultPick =
      expectedValues.length > 0
        ? expectedValues
        : screeningCandidates[0]
          ? [screeningCandidates[0].value]
          : [];
    const rest = { ...(q.config_json ?? {}) };
    if (defaultPick.length > 0) {
      rest.expected_option_values = defaultPick;
    }
    change({ is_screening: true, is_required: true, config_json: rest });
  }

  function switchType(type: Question['question_type']) {
    const choice = isChoice(type);
    const keepScreening = choice || type === 'yes_no';
    const nextPatch = (): Partial<Question> => ({
      question_type: type,
      options: choice ? (q.options.length ? q.options : [newOption(), newOption()]) : [],
      randomize_options: choice ? q.randomize_options : false,
      is_screening: keepScreening ? q.is_screening : false,
      config_json: {},
    });

    if (!choice && q.options.some(o => o.label.trim())) {
      ask({
        title: 'เปลี่ยนประเภท' + name + '?',
        description: 'เมื่อเปลี่ยนเป็น “' + types[type] + '” ตัวเลือกเดิมทั้งหมดของข้อนี้จะถูกลบออกจากร่าง',
        action: 'เปลี่ยนประเภท',
        onConfirm: () => change(nextPatch()),
      });
      return;
    }
    change(nextPatch());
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
          <AutoGrowTextarea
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
            disabled={hasUnknownConfig}
            onChange={e => switchType(e.target.value as Question['question_type'])}
          >
            {Object.entries(types).map(([key, text]) => (
              <option value={key} key={key}>{text}</option>
            ))}
          </select>
        </label>
      </div>

      {hasUnknownConfig && <p className="td-muted">ข้อนี้มีการตั้งค่าพิเศษ จึงคงประเภทเดิมไว้</p>}

      <label className="min-w-0">
        <span className="sr-only">คำอธิบาย{name}</span>
        <AutoGrowTextarea
          className="sb-q-desc"
          rows={1}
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
                  <AutoGrowTextarea
                    id={id + '-' + i}
                    singleLine
                    rows={1}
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
                    const remaining = q.options.filter((_, j) => i !== j);
                    const nextExpected = expectedValues.filter((v) => v !== opt.value);
                    const nextConfig = { ...(q.config_json ?? {}) };
                    if (nextExpected.length > 0) {
                      nextConfig.expected_option_values = nextExpected;
                    } else {
                      delete nextConfig.expected_option_values;
                    }
                    change({ options: remaining, config_json: nextConfig });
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

      {/* Quality Controls: Randomize Options + Attention/Screening Check */}
      {supportsScreening && (
        <div className="sb-quality-bar">
          <div className="sb-quality-toggles">
            {supportsRandomize && (
              <div className="sb-quality-item">
                <label className="sb-toggle">
                  <input
                    type="checkbox"
                    checked={q.randomize_options}
                    onChange={(e) => change({ randomize_options: e.target.checked })}
                  />
                  <span>สุ่มลำดับตัวเลือก</span>
                </label>
                <InfoTip
                  label="สุ่มลำดับตัวเลือก"
                  title="สุ่มลำดับตัวเลือกอัตโนมัติ"
                  text="ระบบจะสลับลำดับตัวเลือกให้ผู้ตอบแต่ละคนเพื่อลดอคติจากตำแหน่งข้อ โดยลำดับจะคงเดิมสำหรับผู้ตอบคนเดิมแม้กดรีเฟรชหน้า"
                  align="start"
                />
              </div>
            )}

            <div className="sb-quality-item">
              <label className="sb-toggle">
                <input
                  type="checkbox"
                  checked={q.is_screening}
                  onChange={(e) => toggleScreening(e.target.checked)}
                />
                <span>ข้อตรวจความตั้งใจ</span>
              </label>
              <InfoTip
                label="ข้อตรวจความตั้งใจ"
                title="ข้อตรวจความตั้งใจ (Attention Check)"
                text="ใช้แทรกคำถามเช็กว่าผู้ตอบอ่านคำถามจริง เช่น 'กรุณาเลือกข้อ 3 เพื่อยืนยัน' หากผู้ตอบเลือกไม่ตรงตัวเลือกที่กำหนด ระบบจะติดธงส่งให้ทีมงานกลางตรวจคุณภาพอัตโนมัติ"
                align="start"
              />
            </div>
          </div>

          {q.is_screening && (
            <div className="sb-screening-picker">
              <span className="sb-screening-label">
                ตัวเลือกที่ถูกต้องสำหรับข้อนี้ ({q.question_type === 'multiple_choice' ? 'เลือกได้หลายข้อ' : 'เลือก 1 ข้อ'}):
              </span>
              <div className="sb-screening-chips" role="group" aria-label="เลือกคำตอบที่ถูกต้องสำหรับตรวจความตั้งใจ">
                {screeningCandidates.map((cand) => {
                  const picked = expectedValues.includes(cand.value);
                  return (
                    <button
                      key={cand.value}
                      type="button"
                      className="sb-screening-chip"
                      aria-pressed={picked}
                      onClick={() => {
                        if (q.question_type === 'multiple_choice') {
                          updateExpectedValues(
                            picked
                              ? expectedValues.filter((v) => v !== cand.value)
                              : [...expectedValues, cand.value],
                          );
                        } else {
                          updateExpectedValues([cand.value]);
                        }
                      }}
                    >
                      {cand.label}
                    </button>
                  );
                })}
              </div>
              {expectedValues.length === 0 && (
                <span className="sb-screening-warn">
                  กรุณาเลือกคำตอบที่ถูกต้องอย่างน้อย 1 ตัวเลือก
                </span>
              )}
            </div>
          )}
        </div>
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
