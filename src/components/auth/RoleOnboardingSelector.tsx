'use client';

import { useState } from 'react';
import { selectRoleFormAction } from '@/features/auth/actions';
import type { SelfServiceRole } from '@/features/auth/schemas';

interface RoleOnboardingSelectorProps {
  existingRoles: string[];
}

const ROLE_OPTIONS: {
  id: SelfServiceRole;
  pillLabel: string;
  description: string;
  bullets: string[];
}[] = [
  {
    id: 'respondent',
    pillLabel: 'ผู้ตอบแบบสอบถาม',
    description: 'จัดการโปรไฟล์สำหรับจับคู่กลุ่มตัวอย่าง ตรวจสอบสถานะ e-KYC และยอด Ledger จริง',
    bullets: [
      'บันทึกโปรไฟล์ลงฐานข้อมูล PostgreSQL อย่างปลอดภัย',
      'ตรวจสอบสถานะการยืนยันตัวตน (Not Configured / Sandbox / ThaID)',
      'ดูยอดคงเหลือและรายการแบบสอบถามตามจริง',
    ],
  },
  {
    id: 'researcher',
    pillLabel: 'นักวิจัย / ผู้สร้างแบบสอบถาม',
    description: 'พื้นที่จัดการโครงการวิจัย เตรียมตรวจคำถามและหลักฐานจริยธรรมก่อนเผยแพร่',
    bullets: [
      'จัดการภาพรวมโครงการวิจัยและสถานะ Adapter จริง',
      'เตรียมพร้อมสำหรับ Survey Builder และ AI Research Guardian',
      'สลับกลับมาเป็นผู้ตอบได้ทุกเมื่อด้วยบัญชีเดียว',
    ],
  },
];

export function RoleOnboardingSelector({ existingRoles }: RoleOnboardingSelectorProps) {
  const defaultRole: SelfServiceRole = existingRoles.includes('researcher') &&
    !existingRoles.includes('respondent')
    ? 'researcher'
    : 'respondent';

  const [selectedRole, setSelectedRole] = useState<SelfServiceRole>(defaultRole);
  const currentOption = ROLE_OPTIONS.find((r) => r.id === selectedRole) ?? ROLE_OPTIONS[0];

  return (
    <form action={selectRoleFormAction} className="mt-8 w-full max-w-[560px]">
      <input type="hidden" name="role" value={selectedRole} />

      <p className="text-center text-lg font-semibold text-[#111827]">
        คุณต้องการใช้งานตอบดีแบบไหน?
      </p>

      {/* Fastwork-style Pill Chip Selector */}
      <div
        role="radiogroup"
        aria-label="เลือกบทบาทการใช้งาน"
        className="mt-5 flex flex-wrap items-center justify-center gap-3"
      >
        {ROLE_OPTIONS.map((option) => {
          const isSelected = option.id === selectedRole;
          const alreadyActive = existingRoles.includes(option.id);
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => setSelectedRole(option.id)}
              className={`inline-flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-semibold transition ${
                isSelected
                  ? 'border-[#111827] bg-[#111827] text-white shadow-sm'
                  : 'border-[#e5e7eb] bg-white text-[#374151] hover:border-[#9ca3af]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isSelected ? 'bg-[#f37321]' : 'bg-[#d1d5db]'
                }`}
                aria-hidden="true"
              />
              <span>{option.pillLabel}</span>
              {alreadyActive && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isSelected ? 'bg-white/15 text-white' : 'bg-[#f3f4f6] text-[#6b7280]'
                  }`}
                >
                  เปิดใช้แล้ว
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Role Details */}
      <div className="mt-6 rounded-[20px] border border-[#e5e7eb] bg-white p-6 text-left shadow-xs">
        <p className="text-sm font-semibold text-[#111827]">{currentOption.description}</p>
        <ul className="mt-3 space-y-1.5 text-xs text-[#4b5563]">
          {currentOption.bullets.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#f37321]" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-7 flex justify-center">
        <button type="submit" className="btn-pill-dark min-w-[220px]">
          เข้าสู่พื้นที่{currentOption.pillLabel} →
        </button>
      </div>
    </form>
  );
}
