'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';

const ResponseForm = dynamic(
  () => import('./ResponseForm').then((mod) => mod.ResponseForm),
  { loading: () => <p className="td-muted mt-4">กำลังโหลดแบบฟอร์มทดลอง…</p> },
);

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
  const [openedIds, setOpenedIds] = useState<Record<string, true>>({});
  const matches = items.filter(item =>
    [item.title, item.description, item.category].join(' ').toLowerCase()
      .includes(query.toLowerCase().trim())
  );
  return (
    <>
      <p className="td-muted">ดูรายละเอียดก่อนตัดสินใจ การทดลองไม่มีการจ่ายเงินจริง</p>
      <label className="td-field">ค้นหาจากชื่อ หัวข้อ หรือหมวดหมู่
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      <p role="status" className="td-muted">{matches.length ? 'พบ ' + matches.length + ' รายการ' : 'ไม่พบแบบสอบถาม ลองใช้คำค้นอื่น'}</p>
      {matches.map(item => (
        <details
          className="td-panel"
          key={item.id}
          onToggle={(e) => {
            if (e.currentTarget.open && !openedIds[item.id]) {
              setOpenedIds((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: true }));
            }
          }}
        >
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
          {item.trial && !item.own && openedIds[item.id] && (
            <ResponseForm survey={item.trial.id} version={item.trial.version}
              consentVersion={item.consentVersion} consent={item.consent} />
          )}
        </details>
      ))}
    </>
  );
}
