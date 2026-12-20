import Link from 'next/link';
import { ChipSelect, type ChipOption } from './ChipSelect';

interface Options {
  label: string;
  options: readonly ChipOption[];
}

export function Choice({ label, options, value, onChange, required }: Options & {
  value: string | null;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <label className="td-field">{label}
      <select value={value ?? ''} onChange={e => onChange(e.target.value)} required={required}>
        <option value="">{required ? 'เลือกประเภท' : 'ยังไม่ระบุ'}</option>
        {value && !options.some(o => o.value === value) && <option value={value}>{value}</option>}
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Multiple({ label, options, values, onChange, limit }: Options & {
  values: string[] | null;
  onChange: (values: string[]) => void;
  limit: number;
}) {
  const selected = values ?? [];
  const extra = selected.filter(value => !options.some(o => o.value === value));
  return (
    <fieldset>
      <legend>{label}</legend>
      <ChipSelect options={[...options, ...extra.map(value => ({ value, label: value }))]}
        selected={selected} onChange={onChange} multiple maxSelect={limit}
        searchable={options.length > 6} searchPlaceholder={'ค้นหา' + label} />
    </fieldset>
  );
}

export function FormActions({ saving, error, cancel, label }: {
  saving: boolean; error: string; cancel: string; label: string;
}) {
  return (
    <>
      {error && <p className="text-[var(--tb-danger)]" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-4">
        <button className="td-primary" type="submit" disabled={saving}>
          {saving ? 'กำลังบันทึก…' : label}
        </button>
        {!saving && <Link href={cancel} className="td-link">กลับโดยไม่บันทึก</Link>}
      </div>
    </>
  );
}
