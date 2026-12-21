import Link from 'next/link';
import { decline, provinceLabel, toggleAnswers } from '@/modules/profiles/answers';
import {
  PROVINCE_OPTIONS,
  REGION_OPTIONS,
  regionForProvince,
} from '@/modules/profiles/options';
import type { ChipOption } from './ChipSelect';

const INTEREST_ICONS: Record<string, string> = {
  shopping: 'M6 7h12l-1 12H7L6 7Zm3 0V6a3 3 0 0 1 6 0v1',
  food: 'M6 3v7a2 2 0 0 0 2 2h1v9M16 3v18m0-11a3 3 0 0 0 3-3V3',
  health: 'M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.4-7 10-7 10Z',
  beauty: 'M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4L12 3Zm6 12 .9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9L18 15Z',
  technology: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6Zm4 14h8m-4-4v4',
  finance: 'M3 17l6-6 4 4 7-8m-5 0h5v5',
  travel: 'M21 16v-2l-8-5V4a1 1 0 1 0-2 0v5l-8 5v2l8-2.5V19l-2 1.5V22l3-1 3 1v-1.5L13 19v-5.5L21 16Z',
  education: 'M3 9l9-4 9 4-9 4-9-4Zm3 2v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5',
  entertainment: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Zm6 3 5 2.5L10 15v-5Z',
  gaming: 'M6 9h12a3 3 0 0 1 3 3l-1 4a2.5 2.5 0 0 1-4.3 1.2L14 15h-4l-1.7 2.2A2.5 2.5 0 0 1 4 16l-1-4a3 3 0 0 1 3-3Zm2 2v2m-1-1h2m6-1h.01M18 13h.01',
  lifestyle: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1v-8Z',
  sports: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-6.4 4.5c2.6 1.2 4.6 3.5 5.4 6.5m7.4-6.5c-2.6 1.2-4.6 3.5-5.4 6.5',
  automotive: 'M5 13l1.5-4.5A2 2 0 0 1 8.4 7h7.2a2 2 0 0 1 1.9 1.5L19 13m-14 0h14v5h-2v-1H7v1H5v-5Zm3 2h.01M16 15h.01',
  pets: 'M7 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm10 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm-6.5-2.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm3 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM12 12c-2.5 0-4.5 2-4.5 4.2 0 1.4 1 2.3 2.3 2.3 1 0 1.6-.4 2.2-.4s1.2.4 2.2.4c1.3 0 2.3-.9 2.3-2.3C16.5 14 14.5 12 12 12Z',
  arts: 'M9 18V7l10-2v11M9 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm10-2a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  sustainability: 'M5 20c1-7 6-13 15-15-1 9-6 14-15 15Zm0 0 6-6',
  other: 'M12 5v14M5 12h14',
};

function InterestGlyph({ code }: { code: string }) {
  const path = INTEREST_ICONS[code] ?? INTEREST_ICONS.other;
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

interface QuestionHeaderProps {
  title: string;
  hint?: string;
  badge?: string;
  hasValue?: boolean;
  onClear?: () => void;
}

function QuestionHeader({ title, hint, badge, hasValue, onClear }: QuestionHeaderProps) {
  return (
    <div className="ob-q-head">
      <div className="ob-q-title-row">
        <span className="ob-q-title">{title}</span>
        {badge && <span className="ob-q-badge">{badge}</span>}
        {hasValue && onClear && (
          <button type="button" className="ob-clear-btn" onClick={onClear}>
            ล้างคำตอบ
          </button>
        )}
      </div>
      {hint && <p className="ob-q-hint">{hint}</p>}
    </div>
  );
}

interface SingleChoiceCardsProps {
  label: string;
  hint?: string;
  options: readonly ChipOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  columns?: 2 | 3;
}

export function RadioCardGroup({
  label,
  hint,
  options,
  value,
  onChange,
  columns = 2,
}: SingleChoiceCardsProps) {
  const hasUnknownValue =
    Boolean(value) &&
    value !== decline.value &&
    !options.some((o) => o.value === value);
  const allOptions = hasUnknownValue
    ? [...options, { value: value!, label: value! }]
    : options;

  return (
    <fieldset className="ob-question">
      <legend className="sr-only">{label}</legend>
      <QuestionHeader
        title={label}
        hint={hint}
        hasValue={Boolean(value)}
        onClear={() => onChange(null)}
      />
      <div
        className={columns === 3 ? 'ob-option-grid ob-option-grid-3' : 'ob-option-grid'}
        role="radiogroup"
        aria-label={label}
      >
        {allOptions.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(opt.value)}
              className={active ? 'ob-card-opt ob-card-opt-active' : 'ob-card-opt'}
            >
              <span className="ob-radio-dot" aria-hidden="true" />
              <span className="ob-opt-label">{opt.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          role="radio"
          aria-checked={value === decline.value}
          onClick={() => onChange(decline.value)}
          className={
            value === decline.value
              ? 'ob-card-opt ob-card-opt-muted ob-card-opt-active'
              : 'ob-card-opt ob-card-opt-muted'
          }
        >
          <span className="ob-radio-dot" aria-hidden="true" />
          <span className="ob-opt-label">{decline.label}</span>
        </button>
      </div>
    </fieldset>
  );
}

interface SelectFieldProps {
  id: string;
  label: string;
  hint?: string;
  placeholder: string;
  options: readonly ChipOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  footerNote?: string | null;
  legacyFormatter?: (val: string) => string;
}

export function SelectDropdown({
  id,
  label,
  hint,
  placeholder,
  options,
  value,
  onChange,
  footerNote,
  legacyFormatter,
}: SelectFieldProps) {
  const hasUnknownValue =
    Boolean(value) &&
    value !== decline.value &&
    !options.some((o) => o.value === value);

  return (
    <div className="ob-question">
      <QuestionHeader
        title={label}
        hint={hint}
        hasValue={Boolean(value)}
        onClear={() => onChange(null)}
      />
      <div className="ob-select-wrap">
        <select
          id={id}
          aria-label={label}
          className="ob-select"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value || null)}
        >
          <option value="">{placeholder}</option>
          {hasUnknownValue && (
            <option value={value!}>
              {legacyFormatter ? legacyFormatter(value!) : value}
            </option>
          )}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
          <option value={decline.value}>{decline.label}</option>
        </select>
        <svg
          className="ob-select-caret"
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </div>
      {footerNote && <p className="ob-derived-note">{footerNote}</p>}
    </div>
  );
}

export function ProvinceDropdown({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (province: string | null, derivedRegion: string | null) => void;
}) {
  const derivedRegionCode =
    value === decline.value
      ? decline.value
      : value
        ? regionForProvince(value)
        : null;
  const derivedRegionLabel =
    derivedRegionCode && derivedRegionCode !== decline.value
      ? REGION_OPTIONS.find((r) => r.value === derivedRegionCode)?.label ?? null
      : null;

  return (
    <SelectDropdown
      id="ob-province-select"
      label="จังหวัดที่พำนักปัจจุบัน"
      hint="เลือกจากรายชื่อครบทั้ง 77 จังหวัด ระบบจะจัดกลุ่มภูมิภาคให้อัตโนมัติ ไม่ต้องระบุที่อยู่ละเอียด"
      placeholder="— เลือกจังหวัดของคุณ —"
      options={PROVINCE_OPTIONS}
      value={value}
      legacyFormatter={provinceLabel}
      onChange={(nextProvince) => {
        const nextRegion =
          nextProvince === decline.value
            ? decline.value
            : nextProvince
              ? regionForProvince(nextProvince)
              : null;
        onChange(nextProvince, nextRegion);
      }}
      footerNote={
        derivedRegionLabel
          ? `ภูมิภาคที่จัดกลุ่มอัตโนมัติ: ${derivedRegionLabel}`
          : null
      }
    />
  );
}

interface MultiCardGroupProps {
  label: string;
  hint?: string;
  options: readonly ChipOption[];
  values: string[] | null;
  limit: number;
  onChange: (values: string[]) => void;
  withIcons?: boolean;
}

export function CheckboxCardGroup({
  label,
  hint,
  options,
  values,
  limit,
  onChange,
  withIcons = false,
}: MultiCardGroupProps) {
  const selected = values ?? [];
  const isDeclined = selected.includes(decline.value);
  const selectedCount = isDeclined ? 0 : selected.length;
  const extra = selected.filter(
    (v) => v !== decline.value && !options.some((o) => o.value === v),
  );
  const allOptions = [
    ...options,
    ...extra.map((v) => ({ value: v, label: v })),
  ];

  const badgeText = isDeclined
    ? decline.label
    : selectedCount > 0
      ? `เลือกแล้ว ${selectedCount}/${limit}`
      : `เลือกได้สูงสุด ${limit} ข้อ`;

  return (
    <fieldset className="ob-question">
      <legend className="sr-only">{label}</legend>
      <QuestionHeader
        title={label}
        hint={hint}
        badge={badgeText}
        hasValue={selected.length > 0}
        onClear={() => onChange([])}
      />

      <div className="ob-option-grid">
        {allOptions.map((opt) => {
          const active = selected.includes(opt.value);
          const atLimit = !active && !isDeclined && selectedCount >= limit;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              disabled={atLimit}
              onClick={() => onChange(toggleAnswers(selected, opt.value, limit))}
              className={
                active
                  ? 'ob-card-opt ob-card-opt-active'
                  : 'ob-card-opt'
              }
            >
              {withIcons ? (
                <span className="ob-opt-icon" aria-hidden="true">
                  <InterestGlyph code={opt.value} />
                </span>
              ) : (
                <span className="ob-check-box" aria-hidden="true">
                  {active && (
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </span>
              )}
              <span className="ob-opt-label">{opt.label}</span>
              {withIcons && (
                <span className="ob-check-box ob-check-box-end" aria-hidden="true">
                  {active && (
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="ob-decline-row">
        <button
          type="button"
          aria-pressed={isDeclined}
          onClick={() => onChange(toggleAnswers(selected, decline.value, limit))}
          className={
            isDeclined
              ? 'ob-decline-btn ob-decline-btn-active'
              : 'ob-decline-btn'
          }
        >
          <span className="ob-radio-dot" aria-hidden="true" />
          <span>{decline.label}ในข้อนี้</span>
        </button>
        {!isDeclined && selectedCount >= limit && (
          <span role="status" className="ob-limit-note">
            เลือกครบ {limit} ข้อแล้ว (แตะข้อที่เลือกอยู่เพื่อยกเลิกก่อนเลือกเพิ่ม)
          </span>
        )}
      </div>
    </fieldset>
  );
}

export function FormActions({
  saving,
  error,
  cancel,
  label,
}: {
  saving: boolean;
  error: string;
  cancel: string;
  label: string;
}) {
  return (
    <>
      {error && (
        <p className="ob-error-banner" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-4">
        <button className="td-primary" type="submit" disabled={saving}>
          {saving ? 'กำลังบันทึก…' : label}
        </button>
        {!saving && (
          <Link href={cancel} className="td-link">
            กลับโดยไม่บันทึก
          </Link>
        )}
      </div>
    </>
  );
}
