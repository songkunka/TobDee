'use client';

import { useState } from 'react';
import Link from 'next/link';

interface ShowcaseTab {
  id: string;
  label: string;
  badge: string;
  title: string;
  subtitle: string;
  highlights: string[];
  previewCards: {
    label: string;
    value: string;
    note: string;
  }[];
  ctaHref: string;
  ctaLabel: string;
}

const TABS: ShowcaseTab[] = [
  {
    id: 'respondent',
    label: 'ฝั่งผู้ตอบแบบสอบถาม',
    badge: 'RESPONDENT WORKSPACE',
    title: 'ตอบงานที่ตรงกับคุณ พร้อมสถานะโปร่งใส',
    subtitle:
      'จัดการข้อมูลโปรไฟล์สำหรับจับคู่กลุ่มตัวอย่าง (Matching) และตรวจสอบสถานะการยืนยันตัวตนและบัญชีค่าตอบแทนจริงในที่เดียว',
    highlights: [
      'กรอกคุณสมบัติครั้งเดียวเพื่อจับคู่งานวิจัยที่เหมาะสม',
      'แสดงสถานะ e-KYC / ThaID ตามจริง ไม่จำลองผลสำเร็จ',
      'ไม่เปิดเผยตัวตนจริงให้ผู้วิจัย (Pseudonymous Profile)',
    ],
    previewCards: [
      {
        label: 'การเก็บข้อมูลโปรไฟล์',
        value: 'Self-reported',
        note: 'บันทึกแยกแหล่งที่มาและสถานะยืนยันชัดเจน',
      },
      {
        label: 'ความปลอดภัยข้อมูล',
        value: 'RLS Protected',
        note: 'เข้าถึงได้เฉพาะเจ้าของบัญชีเท่านั้น',
      },
      {
        label: 'บัตรประชาชนดิบ',
        value: 'ไม่จัดเก็บ',
        note: 'เก็บเฉพาะสถานะและเลขอ้างอิงจากผู้ให้บริการ',
      },
    ],
    ctaHref: '/register',
    ctaLabel: 'เริ่มในฐานะผู้ตอบ →',
  },
  {
    id: 'researcher',
    label: 'ฝั่งนักวิจัย / องค์กร',
    badge: 'RESEARCHER WORKSPACE',
    title: 'สร้างงานวิจัยที่ได้ข้อมูลจริงจากกลุ่มเป้าหมาย',
    subtitle:
      'ออกแบบมาเพื่อรองรับทั้งงานวิจัยทางวิชาการและการสำรวจตลาด พร้อมขั้นตอนคัดกรองคำถามและหลักฐานจริยธรรมก่อนเผยแพร่',
    highlights: [
      'แยก Draft และ Published Version อย่างเป็นระบบ (Phase 2)',
      'มีพื้นที่ตรวจสอบคำถามชี้นำและเอกสาร EC/IRB (Phase 3)',
      'ส่งออกข้อมูลด้วยรหัสแทนตัวแบบปลอดภัย (Phase 5)',
    ],
    previewCards: [
      {
        label: 'Research Guardian',
        value: 'AI Adapter',
        note: 'ช่วยสังเกตคำถามชี้นำโดยไม่แก้ไขคำถามอัตโนมัติ',
      },
      {
        label: 'Publish Gate',
        value: 'Server Guard',
        note: 'ล็อกการเผยแพร่จนกว่าเอกสารและเงื่อนไขจะครบ',
      },
      {
        label: 'การสลับบทบาท',
        value: 'Multi-Role',
        note: 'หนึ่งบัญชีสลับใช้งานได้ทั้งผู้ตอบและนักวิจัย',
      },
    ],
    ctaHref: '/register',
    ctaLabel: 'เริ่มในฐานะนักวิจัย →',
  },
  {
    id: 'ethics',
    label: 'จริยธรรม & PDPA',
    badge: 'TRUST & GOVERNANCE',
    title: 'ออกแบบบนหลักความจริงและความปลอดภัยตั้งแต่ระดับฐานข้อมูล',
    subtitle:
      'แยกสภาพแวดล้อมการพัฒนา (Local / Sandbox / Production) และบันทึกประวัติการยอมรับข้อกำหนดแยกเวอร์ชันชัดเจน',
    highlights: [
      'แยกการยอมรับ Terms (v1.0) และ Privacy Notice (PDPA v1.0)',
      'บังคับ Production Guard ห้ามใช้โหมด Sandbox บน Production',
      'บันทึก Audit Log ฝั่ง Server โดยไม่เก็บ PII หรือ Secret',
    ],
    previewCards: [
      {
        label: 'นโยบายความจริง',
        value: 'Zero Fake Stats',
        note: 'ไม่แสดงจำนวนผู้ตอบหรือรายได้สมมติบนหน้าเว็บ',
      },
      {
        label: 'Row Level Security',
        value: 'PostgreSQL RLS',
        note: 'ป้องกันการเข้าถึงข้อมูลข้ามบัญชีตั้งแต่ระดับ DB',
      },
      {
        label: 'Environment Isolation',
        value: 'Env Guard',
        note: 'แยกข้อมูลทดสอบออกจากระบบจริงชัดเจน',
      },
    ],
    ctaHref: '/privacy',
    ctaLabel: 'อ่านประกาศความเป็นส่วนตัว →',
  },
];

export function RoleShowcaseTabs() {
  const [activeId, setActiveId] = useState<string>('respondent');
  const activeTab = TABS.find((t) => t.id === activeId) ?? TABS[0];

  return (
    <div className="mt-10">
      <div
        role="tablist"
        aria-label="มุมมองการใช้งานแพลตฟอร์มตอบดี"
        className="mx-auto flex max-w-fit flex-wrap items-center justify-center gap-2 rounded-full border border-[#e5e7eb] bg-[#f7f7f7] p-1.5"
      >
        {TABS.map((tab) => {
          const isSelected = tab.id === activeTab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveId(tab.id)}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition sm:px-5 sm:text-sm ${
                isSelected
                  ? 'bg-[#111827] text-white shadow-sm'
                  : 'text-[#4b5563] hover:text-[#111827]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        className="mt-6 rounded-[24px] border border-[#e5e7eb] bg-white p-6 shadow-sm sm:p-10"
      >
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#e5e7eb] bg-[#f7f7f7] px-3 py-1 text-[11px] font-bold tracking-wider text-[#111827]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#f37321]" aria-hidden="true" />
              {activeTab.badge}
            </span>
            <h3 className="mt-4 text-2xl font-bold text-[#111827] sm:text-3xl">
              {activeTab.title}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-[#6b7280] sm:text-base">
              {activeTab.subtitle}
            </p>

            <ul className="mt-5 space-y-2.5 text-sm text-[#374151]">
              {activeTab.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span
                    className="mt-1 inline-block h-2 w-2 shrink-0 rounded-full bg-[#f37321]"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-7">
              <Link href={activeTab.ctaHref} className="btn-pill-dark">
                {activeTab.ctaLabel}
              </Link>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-[#e5e7eb] bg-[#f7f7f7] p-4 sm:p-5">
            {activeTab.previewCards.map((card) => (
              <div
                key={card.label}
                className="rounded-xl border border-[#e5e7eb] bg-white p-4 transition hover:border-[#d1d5db]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#6b7280]">{card.label}</span>
                  <span className="rounded-full bg-[#f3f4f6] px-2.5 py-0.5 text-xs font-bold text-[#111827]">
                    {card.value}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#4b5563]">{card.note}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
