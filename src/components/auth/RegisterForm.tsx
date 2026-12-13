'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { registerAction, type AuthActionState } from '@/features/auth/actions';

const initialState: AuthActionState = {};

export function RegisterForm() {
  const [state, formAction, isPending] = useActionState(registerAction, initialState);

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#f5c2c0] bg-[var(--status-error-bg)] px-4 py-3 text-xs font-medium text-[var(--status-error-text)]"
        >
          {state.error}
        </div>
      )}

      {state?.success && (
        <div
          role="status"
          className="rounded-2xl border border-[#b7e4c7] bg-[var(--status-success-bg)] px-4 py-3 text-xs font-medium text-[var(--status-success-text)]"
        >
          {state.success}
        </div>
      )}

      <label className="block text-xs font-semibold text-[#374151]">
        <span className="mb-1.5 block pl-2">ชื่อที่ใช้แสดง</span>
        <input
          type="text"
          name="displayName"
          required
          minLength={2}
          maxLength={100}
          placeholder="ชื่อหรือนามแฝงของคุณ"
          className="fw-input"
        />
      </label>

      <label className="block text-xs font-semibold text-[#374151]">
        <span className="mb-1.5 block pl-2">อีเมล</span>
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          className="fw-input"
        />
      </label>

      <label className="block text-xs font-semibold text-[#374151]">
        <span className="mb-1.5 block pl-2">รหัสผ่าน (อย่างน้อย 8 ตัวอักษร)</span>
        <input
          type="password"
          name="password"
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="อย่างน้อย 8 ตัวอักษร"
          className="fw-input"
        />
      </label>

      <div className="space-y-2.5 rounded-2xl border border-[#e5e7eb] bg-[#f7f7f7] p-4 text-xs">
        <label className="flex items-start gap-2.5 text-[#111827]">
          <input
            type="checkbox"
            name="acceptTerms"
            required
            className="mt-0.5 h-4 w-4 accent-[#111827]"
          />
          <span>
            ฉันยอมรับ{' '}
            <Link href="/terms" className="font-semibold text-[#111827] underline">
              ข้อกำหนดการใช้งาน (v1.0)
            </Link>{' '}
            <span className="text-[var(--status-error-text)]">*</span>
          </span>
        </label>

        <label className="flex items-start gap-2.5 text-[#111827]">
          <input
            type="checkbox"
            name="acknowledgePrivacy"
            required
            className="mt-0.5 h-4 w-4 accent-[#111827]"
          />
          <span>
            ฉันรับทราบ{' '}
            <Link href="/privacy" className="font-semibold text-[#111827] underline">
              ประกาศความเป็นส่วนตัว (PDPA v1.0)
            </Link>{' '}
            <span className="text-[var(--status-error-text)]">*</span>
          </span>
        </label>

        <label className="flex items-start gap-2.5 text-[#6b7280]">
          <input
            type="checkbox"
            name="marketingOptIn"
            className="mt-0.5 h-4 w-4 accent-[#111827]"
          />
          <span>ยินยอมรับข่าวสารและแบบสอบถามแนะนำเพิ่มเติม (ไม่บังคับ)</span>
        </label>
      </div>

      <button type="submit" disabled={isPending} className="btn-pill-dark w-full">
        {isPending ? 'กำลังสร้างบัญชี...' : 'สร้างบัญชีและดำเนินการต่อ'}
      </button>

      <div className="pt-2 text-center text-xs text-[#6b7280]">
        มีบัญชีอยู่แล้ว?{' '}
        <Link href="/login" className="font-semibold text-[#111827] underline">
          เข้าสู่ระบบ
        </Link>
      </div>
    </form>
  );
}
