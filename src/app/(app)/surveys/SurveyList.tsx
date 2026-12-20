'use client';

import dynamic from 'next/dynamic';
import { memo, useState } from 'react';

const ResponseForm = dynamic(() => import('./ResponseForm').then(module => module.ResponseForm), {
  loading: () => <p role="status">กำลังโหลดแบบตอบ…</p>,
});

interface Survey {
  id: string;
  own: boolean;
  trial: { id: string; version: string } | null;
  consent: string;
  consentVersion: string;
  starts: string | null;
  ends: string | null;
  title: string;
  description: string | null;
  category: string;
  minutes: number | null;
  reward: number | null;
}

function localTime(value: string) {
  return new Date(value).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' });
}

export function SurveyList({ items }: { items: Survey[] }) {
  const [query, setQuery] = useState('');
  const term = query.toLowerCase().trim();
  const matches = !term ? items : items.filter(item =>
    [item.title, item.description, item.category].join(' ').toLowerCase()
      .includes(term)
  );
  return (
    <>
      <p className="td-muted">ดูรายละเอียดก่อนตัดสินใจ การทดลองไม่มีการจ่ายเงินจริง</p>
      <label className="td-field">ค้นหาจากชื่อ หัวข้อ หรือหมวดหมู่
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      <p role="status" className="td-muted">{matches.length ? 'พบ ' + matches.length + ' รายการ' : 'ไม่พบแบบสอบถาม ลองใช้คำค้นอื่น'}</p>
      {matches.map(item => <SurveyRow key={item.id} item={item} />)}
    </>
  );
}

// Keep an opened form mounted when its details are collapsed, including unsaved answers.
const SurveyRow = memo(function SurveyRow({ item }: { item: Survey }) {
  const [opened, setOpened] = useState(false);
  return (
    <details className="td-panel" onToggle={event => {
      if (event.currentTarget.open) setOpened(true);
    }}>
      <summary className="font-semibold">{item.title}{item.own && " · ของคุณ (ตอบเองไม่ได้)"}</summary>
      <p className="whitespace-pre-line">{item.description || 'ยังไม่มีคำอธิบายเพิ่มเติม'}</p>
      <p className="td-muted mt-2">
        {item.category}
        {item.minutes != null ? ' · ประมาณ ' + item.minutes + ' นาที' : ' · ยังไม่ระบุเวลา'}
        {item.reward != null && ' · รางวัลทดลอง ' + (item.reward / 100).toFixed(2) + ' บาท'}
      </p>
      <div className="mt-4 space-y-2">
        {item.starts && <p>เริ่ม {localTime(item.starts)} น. (ไทย)</p>}
        <p>{item.ends ? 'สิ้นสุด ' + localTime(item.ends) + ' น. (ไทย)' : 'ยังไม่ระบุวันสิ้นสุด'}</p>
        <h3>เงื่อนไขและความยินยอม {item.consentVersion}</h3>
        <p className="whitespace-pre-wrap">{item.consent.trim() || 'ยังไม่มีรายละเอียดความยินยอม จึงเริ่มไม่ได้'}</p>
        <p>กติกาการตอบครั้งเดียวใช้กับแบบสอบถามทั้งชุด แม้มีการเปลี่ยนเวอร์ชัน เจ้าของตอบโครงการตนเองไม่ได้</p>
      </div>
      {opened && item.trial && !item.own && (
        <ResponseForm survey={item.trial.id} version={item.trial.version}
          consentVersion={item.consentVersion} consent={item.consent} />
      )}
    </details>
  );
});
