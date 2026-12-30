'use client';

import { useActionState } from 'react';
import {
  AGE_BANDS,
  EDUCATIONS,
  GENDERS,
  INCOME_BANDS,
  OCCUPATIONS,
  PROVINCES,
} from '@/features/profile/schemas';
import {
  updateRespondentProfileAction,
  type ProfileActionState,
} from '@/features/profile/actions';

interface RespondentProfileFormProps {
  initialValues: {
    displayName: string;
    ageBand: string;
    gender: string;
    province: string;
    occupation: string;
    education: string;
    incomeBand: string;
    is18PlusDeclared: boolean;
  };
}

const initialState: ProfileActionState = {};

export function RespondentProfileForm({ initialValues }: RespondentProfileFormProps) {
  const [state, formAction, isPending] = useActionState(
    updateRespondentProfileAction,
    initialState
  );

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && (
        <div
          role="alert"
          className="rounded-lg border border-[#f5c2c0] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm text-[var(--status-error-text)]"
        >
          {state.error}
        </div>
      )}

      {state?.success && (
        <div
          role="status"
          className="rounded-lg border border-[#b7e4c7] bg-[var(--status-success-bg)] px-3.5 py-2.5 text-sm text-[var(--status-success-text)]"
        >
          {state.success}
        </div>
      )}

      <label className="block text-sm font-semibold text-[var(--ci-ink)]">
        <span className="mb-1.5 block">ชื่อที่ใช้แสดง</span>
        <input
          type="text"
          name="displayName"
          required
          minLength={2}
          maxLength={100}
          defaultValue={initialValues.displayName}
          className="ci-input"
        />
      </label>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-[var(--ci-ink)]">
          <span className="mb-1.5 block">ช่วงอายุ *</span>
          <select
            name="ageBand"
            required
            defaultValue={initialValues.ageBand || ''}
            className="ci-input"
          >
            <option value="" disabled>
              เลือกช่วงอายุ
            </option>
            {AGE_BANDS.map((band) => (
              <option key={band} value={band}>
                {band} ปี
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm font-semibold text-[var(--ci-ink)]">
          <span className="mb-1.5 block">เพศ *</span>
          <select
            name="gender"
            required
            defaultValue={initialValues.gender || 'ไม่ระบุ'}
            className="ci-input"
          >
            {GENDERS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm font-semibold text-[var(--ci-ink)]">
          <span className="mb-1.5 block">จังหวัด / พื้นที่ *</span>
          <select
            name="province"
            required
            defaultValue={initialValues.province || ''}
            className="ci-input"
          >
            <option value="" disabled>
              เลือกจังหวัด
            </option>
            {PROVINCES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm font-semibold text-[var(--ci-ink)]">
          <span className="mb-1.5 block">อาชีพ *</span>
          <select
            name="occupation"
            required
            defaultValue={initialValues.occupation || ''}
            className="ci-input"
          >
            <option value="" disabled>
              เลือกอาชีพ
            </option>
            {OCCUPATIONS.map((occ) => (
              <option key={occ} value={occ}>
                {occ}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm font-semibold text-[var(--ci-ink)]">
          <span className="mb-1.5 block">ระดับการศึกษา</span>
          <select
            name="education"
            defaultValue={initialValues.education || 'ไม่ระบุ'}
            className="ci-input"
          >
            {EDUCATIONS.map((edu) => (
              <option key={edu} value={edu}>
                {edu}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm font-semibold text-[var(--ci-ink)]">
          <span className="mb-1.5 block">ช่วงรายได้ต่อเดือน</span>
          <select
            name="incomeBand"
            defaultValue={initialValues.incomeBand || 'ไม่ระบุ'}
            className="ci-input"
          >
            {INCOME_BANDS.map((inc) => (
              <option key={inc} value={inc}>
                {inc}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="flex items-start gap-2.5 rounded-xl border border-[var(--ci-line)] bg-[var(--ci-cream)] p-3.5 text-sm">
        <input
          type="checkbox"
          name="is18PlusDeclared"
          required
          defaultChecked={initialValues.is18PlusDeclared}
          className="mt-1 h-4 w-4 accent-[var(--ci-orange-accessible)]"
        />
        <span>
          ฉันยืนยันว่ามีอายุ 20 ปีบริบูรณ์ขึ้นไป (บรรลุนิติภาวะ) และข้อมูลข้างต้นเป็นข้อมูลที่ระบุด้วยตนเอง (Self-reported)
        </span>
      </label>

      <button type="submit" disabled={isPending} className="btn-primary">
        {isPending ? 'กำลังบันทึก...' : 'บันทึกโปรไฟล์ลงฐานข้อมูล'}
      </button>
    </form>
  );
}
