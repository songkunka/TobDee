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
          id="forgot-email-error"
          role="alert"
          className="rounded-xl border border-[#f5c2c0] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-error-text)]"
        >
          {state.error}
        </div>
      )}

      {state?.success && (
        <div
          role="status"
          className="rounded-xl border border-[#bde5d2] bg-[var(--status-success-bg)] px-3.5 py-3 text-sm font-medium leading-relaxed text-[var(--status-success-text)]"
        >
          {state.success}
        </div>
      )}

      <div className="block text-sm font-medium text-[var(--td-ink)]">
        <label htmlFor="forgot-email" className="mb-1.5 block">
          อีเมลที่ใช้สมัคร
        </label>
        <input
          id="forgot-email"
          type="email"
          name="email"
          required
          autoComplete="email"
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={Boolean(state?.error)}
          aria-describedby={state?.error ? 'forgot-email-error' : undefined}
          placeholder="กรอกอีเมล"
          className="h-11 w-full rounded-xl border border-[var(--td-field)] bg-[var(--td-surface)] px-3.5 text-base sm:text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)]"
        />
      </div>

      <button
        type="submit"
        disabled={isPending || !email.trim()}
        className={`flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold transition-colors ${
          !isPending && email.trim()
            ? 'bg-[var(--td-emerald)] text-white hover:bg-[var(--td-emerald-hover)]'
            : 'cursor-not-allowed bg-[var(--td-surface-alt)] text-[var(--td-muted)]'
        }`}
      >
        {isPending ? 'กำลังส่งลิงก์...' : 'ส่งลิงก์ตั้งรหัสผ่านใหม่'}
      </button>

      <div className="border-t border-[var(--td-line)] pt-4 text-center text-sm text-[var(--td-muted)]">
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center font-semibold text-[var(--td-emerald-ink)] underline underline-offset-4 hover:text-[var(--td-emerald)]"
        >
          กลับไปหน้าเข้าสู่ระบบ
        </Link>
      </div>
    </form>
  );
}
