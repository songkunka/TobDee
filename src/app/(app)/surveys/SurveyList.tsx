'use client';

import { DeeDee } from '@/components/brand/DeeDee';
import Link from 'next/link';
import { memo, useRef, useState } from 'react';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { illustration } from '@/components/surveys/illustration';
import './survey-list.css';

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

export function SurveyList({
  items,
  profileComplete = true,
}: {
  items: Survey[];
  profileComplete?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [order, setOrder] = useState('latest');
  const term = query.trim().toLowerCase();
  const matches = (item: Survey) =>
    (!category || item.category === category) &&
    [item.title, item.category, item.description]
      .join(' ')
      .toLowerCase()
      .includes(term);
  const rows = [...items];
  if (order === 'time') rows.sort((a, b) => (a.minutes ?? Infinity) - (b.minutes ?? Infinity));
  if (order === 'reward') rows.sort((a, b) => (b.reward ?? -1) - (a.reward ?? -1));

  return (
    <div className="survey-browser">
      <div className="survey-filters">
        <label>
          <Icon name="search" size={19} />
          <input
            type="search"
            aria-label="ค้นหาแบบสอบถาม"
            placeholder="ค้นหาแบบสอบถาม"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <select
          aria-label="หมวดหมู่"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">ทุกหมวดหมู่</option>
          {[...new Set(items.map((item) => item.category))].map((label) => (
            <option key={label}>{label}</option>
          ))}
        </select>
        <label>
          <Icon name="sort" size={18} />
          <select
            aria-label="เรียงตาม"
            value={order}
            onChange={(event) => setOrder(event.target.value)}
          >
            <option value="latest">ล่าสุดก่อน</option>
            <option value="time">เวลาน้อยที่สุด</option>
            <option value="reward">รางวัลสูงสุด</option>
          </select>
        </label>
      </div>
      <div className="survey-list">
        <div className="survey-line survey-head" aria-hidden="true">
          <span>หัวข้อแบบสอบถาม</span>
          <span>เวลาที่ใช้</span>
          <span>ยอดเข้ากระเป๋าเงิน</span>
        </div>
        {!rows.some(matches) && (
          <p role="status">
            <DeeDee pose={items.length ? 'search' : 'rest'} placement="surveyList" />
            {items.length
              ? 'ไม่พบแบบสอบถาม ลองเปลี่ยนคำค้นหรือหมวดหมู่'
              : 'ยังไม่มีแบบสอบถามที่ตรงกับข้อมูลของคุณในขณะนี้'}
          </p>
        )}
        {rows.map((item) => (
          <SurveyRow
            key={item.id}
            item={item}
            hidden={!matches(item)}
            profileComplete={profileComplete}
          />
        ))}
      </div>
    </div>
  );
}

function SurveyInfo({ item, compact = false }: { item: Survey; compact?: boolean }) {
  const art = illustration(item.title, item.category);
  return (
    <span className="survey-info">
      <span
        className="survey-icon"
        aria-hidden="true"
        style={art ? { backgroundImage: 'url(/dashboard/' + art + '.svg)' } : undefined}
      >
        {!art && <Icon name="surveys" />}
      </span>
      <span>
        <b>{item.title}</b>
        <small>
          {compact
            ? [
                item.minutes != null && 'ประมาณ ' + item.minutes + ' นาที',
                item.reward != null &&
                  'เข้ากระเป๋าเงินเมื่อผ่าน ' + item.reward / 100 + ' บาท',
              ]
                .filter(Boolean)
                .join(' · ')
            : item.category}
        </small>
      </span>
    </span>
  );
}

const SurveyRow = memo(function SurveyRow({
  item,
  hidden,
  profileComplete,
}: {
  item: Survey;
  hidden: boolean;
  profileComplete: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canOpenFullScreen = !item.own && profileComplete && Boolean(item.trial);

  const rowContent = (
    <>
      <SurveyInfo item={item} />
      <span className="survey-time">
        <Icon name="clock" size={16} />
        {item.minutes != null ? 'ประมาณ ' + item.minutes + ' นาที' : 'ไม่ระบุเวลา'}
      </span>
      <strong>
        <span className="sr-only">ยอดเข้ากระเป๋าเงินเมื่อผ่าน </span>
        {item.reward != null ? '฿' + (item.reward / 100).toFixed(2) : '—'}
      </strong>
      <span className="survey-action">
        {item.own ? 'ตอบเองไม่ได้' : 'เริ่มตอบ'}
        <Icon name="arrow" size={17} />
      </span>
    </>
  );

  return (
    <article hidden={hidden} id={'survey-' + item.id}>
      {canOpenFullScreen ? (
        <Link className="survey-line survey-pick" href={`/surveys/${item.id}`}>
          {rowContent}
        </Link>
      ) : (
        <button
          className="survey-line survey-pick"
          type="button"
          disabled={item.own}
          onClick={() => {
            if (!item.own) dialog.current?.showModal();
          }}
        >
          {rowContent}
        </button>
      )}

      {!canOpenFullScreen && !item.own && (
        <dialog
          ref={dialog}
          className="survey-kyc"
          aria-labelledby={'kyc-' + item.id}
          aria-describedby={'reason-' + item.id}
        >
          <button
            type="button"
            className="survey-close"
            aria-label="ปิด"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
          <span className="survey-icon">
            <Icon name="privacy" size={27} />
          </span>
          <h2 id={'kyc-' + item.id}>กรุณายืนยันตัวตนให้ครบก่อนเริ่มตอบ</h2>
          <p id={'reason-' + item.id}>
            คุณยังดำเนินการไม่ครบทั้ง 2 ขั้นตอน กรุณาตั้งค่าข้อมูลจับคู่แบบสอบถามและยืนยันตัวตนด้วยบัตรประชาชนให้ครบก่อนเริ่มทำแบบสอบถาม
          </p>
          <ul className="survey-req-list">
            <li data-done={profileComplete}>
              <span aria-hidden="true">{profileComplete ? '✓' : '1'}</span>
              <span>
                การตั้งค่าข้อมูลจับคู่แบบสอบถาม ({profileComplete ? 'เสร็จแล้ว' : 'ยังไม่ครบ'})
              </span>
            </li>
            <li data-done={false}>
              <span aria-hidden="true">2</span>
              <span>ยืนยันตัวตนด้วยบัตรประชาชน (ยังไม่ยืนยัน)</span>
            </li>
          </ul>
          <SurveyInfo item={item} compact />
          <Link className="survey-action" href="/kyc?from=/surveys" prefetch={false}>
            ไปหน้ายืนยันตัวตน <Icon name="arrow" size={18} />
          </Link>
        </dialog>
      )}
    </article>
  );
});
