'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import {
  requestPasswordResetAction,
  type AuthActionState,
} from '@/features/auth/actions';

const initialState: AuthActionState = {};

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [state, formAction, isPending] = useActionState(
    requestPasswordResetAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <header>
        <h1 className="text-[22px] font-bold tracking-tight text-[var(--td-ink)]">
          ลืมรหัสผ่าน
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--td-muted)]">
          ระบุอีเมลที่ใช้สมัครสมาชิก ระบบจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ให้คุณ
        </p>
      </header>

      {state?.error && (
        <div
          role="alert"
          className="rounded-xl border border-[#f5c2c0] bg-[#fef2f2] px-3.5 py-2.5 text-sm font-medium text-[#a32c24]"
        >
          {state.error}
        </div>
      )}

      {state?.success && (
        <div
          role="status"
          className="rounded-xl border border-[#bde5d2] bg-[#e6f6ee] px-3.5 py-3 text-sm font-medium leading-relaxed text-[#0f6b47]"
        >
          {state.success}
        </div>
      )}

      <label className="block text-sm font-medium text-[var(--td-ink)]">
        <span className="mb-1.5 block">อีเมลที่ใช้สมัคร</span>
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="กรอกอีเมล"
          className="h-11 w-full rounded-xl border border-[var(--td-field)] bg-white px-3.5 text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)]"
        />
      </label>

      <button
        type="submit"
        disabled={isPending || !email.trim()}
        className={`flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold transition ${
          !isPending && email.trim()
            ? 'bg-[var(--td-emerald)] text-white hover:bg-[var(--td-emerald-hover)]'
            : 'cursor-not-allowed bg-[#d4dce6] text-[#64748b]'
        }`}
      >
        {isPending ? 'กำลังส่งลิงก์...' : 'ส่งลิงก์ตั้งรหัสผ่านใหม่'}
      </button>

      <div className="border-t border-[#e8f0ec] pt-4 text-center text-sm text-[var(--td-muted)]">
        <Link
          href="/login"
          className="font-semibold text-[var(--td-emerald-hover)] underline underline-offset-4 hover:text-[var(--td-emerald)]"
        >
          กลับไปหน้าเข้าสู่ระบบ
        </Link>
      </div>
    </form>
  );
}
