import { useState } from 'react';
import { decline, provinceLabel } from '@/modules/profiles/answers';
import { PROVINCE_OPTIONS } from '@/modules/profiles/options';
import Link from 'next/link';
import { ChipSelect, type ChipOption } from './ChipSelect';

interface Options {
  label: string;
  options: readonly ChipOption[];
}

interface Single {
  value: string | null;
  onChange: (value: string) => void;
}

export function Choice({ label, options, value, onChange }: Options & Single) {
  const all = [...options, decline];
  if (value && !all.some(o => o.value === value)) all.push({ value, label: value });
  return (
    <fieldset>
      <legend>{label}</legend>
      <ChipSelect options={all} selected={value ? [value] : []}
        onChange={items => onChange(items[0] ?? '')} />
    </fieldset>
  );
}

export function Province({ value, onChange }: Single) {
  const [query, setQuery] = useState('');
  const selected = PROVINCE_OPTIONS.find(o => o.value === value || o.label === value);
  const matches = PROVINCE_OPTIONS.filter(o => o.label.includes(query.trim()));
  const choose = (v: string) => { onChange(v); setQuery(''); };
  return (
    <fieldset className="space-y-2">
      <legend>จังหวัดที่อยู่ปัจจุบัน</legend>
      <p className="td-muted">ใช้ดูพื้นที่ที่ตรงกับกลุ่มเป้าหมาย ไม่ต้องแจ้งที่อยู่เต็ม</p>
      <input type="search" aria-label="ค้นหาจังหวัด" placeholder="ค้นหาจังหวัด เช่น เชียง"
        className="td-search w-full" value={query} onChange={e => setQuery(e.target.value)}
        onKeyDown={e => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          if (matches.length === 1) choose(matches[0].value);
        }} />
      <label className="td-field">เลือกจังหวัด
        <select value={value ?? ''} onChange={e => choose(e.target.value)}>
          <option value="">ยังไม่ตอบ</option>
          {value && value !== decline.value && !matches.some(o => o.value === value) &&
            <option value={value}>{selected?.label ?? provinceLabel(value)}</option>}
          {matches.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          <option value={decline.value}>{decline.label}</option>
        </select>
      </label>
      {query && <div role="status" className="td-muted">
        {matches.length ? 'พบ ' + matches.length + ' จังหวัด เลือกจากรายการ' : 'ไม่พบจังหวัด ลองตรวจตัวสะกด'}
      </div>}
      {query && matches.length <= 6 && matches.map(o =>
        <button key={o.value} type="button" className="td-outline mr-2" onClick={() => choose(o.value)}>{o.label}</button>)}
    </fieldset>
  );
}

export function Multiple({ label, options, values, onChange, limit }: Options & {
  values: string[] | null;
  onChange: (values: string[]) => void;
  limit: number;
}) {
  const selected = values ?? [];
  const extra = selected.filter(value => value !== decline.value && !options.some(o => o.value === value));
  return (
    <fieldset>
      <legend>{label}</legend>
      <ChipSelect options={[...options, decline, ...extra.map(value => ({ value, label: value }))]}
        selected={selected} onChange={onChange} multiple maxSelect={limit}
        searchable={options.length > 14} searchPlaceholder={'ค้นหา' + label} />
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
