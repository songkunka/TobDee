'use client';

import { useState } from 'react';

interface Survey {
  id: string;
  own: boolean;
  title: string;
  description: string | null;
  category: string;
  minutes: number | null;
  reward: number | null;
}

export function SurveyList({ items }: { items: Survey[] }) {
  const [query, setQuery] = useState('');
  const matches = items.filter(item =>
    [item.title, item.description, item.category].join(' ').toLowerCase()
      .includes(query.toLowerCase().trim())
  );
  return (
    <>
      <p className="td-muted">ตอนนี้ดูรายละเอียดได้เท่านั้น ยังไม่เปิดให้ตอบหรือรับเงินจริงผ่านหน้านี้</p>
      <label className="td-field">ค้นหาจากชื่อ หัวข้อ หรือหมวดหมู่
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      <p role="status" className="td-muted">{matches.length ? 'พบ ' + matches.length + ' รายการ' : 'ไม่พบแบบสอบถาม ลองใช้คำค้นอื่น'}</p>
      {matches.map(item => (
        <details className="td-panel" key={item.id}>
          <summary className="font-semibold">{item.title}{item.own && " · ของคุณ (ตอบเองไม่ได้)"}</summary>
          <p className="whitespace-pre-line">{item.description || 'ยังไม่มีคำอธิบายเพิ่มเติม'}</p>
          <p className="td-muted mt-2">
            {item.category}
            {item.minutes != null && ' · ประมาณ ' + item.minutes + ' นาที'}
            {item.reward != null && ' · รางวัลทดลอง ' + (item.reward / 100).toFixed(2) + ' บาท'}
          </p>
        </details>
      ))}
    </>
  );
}
