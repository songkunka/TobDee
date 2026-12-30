'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import {
  updatePasswordAction,
  type AuthActionState,
} from '@/features/auth/actions';
import { evaluatePasswordRules } from '@/features/auth/schemas';

const initialState: AuthActionState = {};

export function ResetPasswordForm({ hasSession }: { hasSession: boolean }) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [state, formAction, isPending] = useActionState(
    updatePasswordAction,
    initialState,
  );

  const checks = evaluatePasswordRules(password);
  const passwordReady = checks.every((r) => r.met);
  const confirmReady = confirmPassword.length > 0 && password === confirmPassword;
  const canSubmit = !isPending && passwordReady && confirmReady;

  if (!hasSession) {
    return (
      <div className="space-y-4">
        <h1 className="text-[22px] font-bold tracking-tight text-[var(--td-ink)]">
          ลิงก์ตั้งรหัสผ่านหมดอายุ
        </h1>
        <p className="text-sm leading-relaxed text-[var(--td-muted)]">
          ลิงก์สำหรับตั้งรหัสผ่านใหม่อาจถูกใช้งานไปแล้วหรือหมดเวลา กรุณาขอลิงก์ใหม่อีกครั้ง
        </p>
        <Link
          href="/forgot-password"
          className="flex h-11 w-full items-center justify-center rounded-full bg-[var(--td-emerald)] text-sm font-semibold text-white transition hover:bg-[var(--td-emerald-hover)]"
        >
          ขอลิงก์ตั้งรหัสผ่านใหม่
        </Link>
        <div className="pt-1 text-center text-sm">
          <Link
            href="/login"
            className="font-semibold text-[var(--td-emerald-hover)] underline underline-offset-4"
          >
            กลับหน้าเข้าสู่ระบบ
          </Link>
        </div>
      </div>
    );
  }

  if (state?.success) {
    return (
      <div className="space-y-4">
        <div
          role="status"
          className="rounded-xl border border-[var(--td-tint-line)] bg-[var(--status-success-bg)] px-4 py-3 text-sm font-medium text-[var(--status-success-text)]"
        >
          {state.success}
        </div>
        <Link
          href="/dashboard"
          className="flex h-11 w-full items-center justify-center rounded-full bg-[var(--td-emerald)] text-sm font-semibold text-white transition hover:bg-[var(--td-emerald-hover)]"
        >
          เข้าสู่พื้นที่ใช้งาน
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <header>
        <h1 className="text-[22px] font-bold tracking-tight text-[var(--td-ink)]">
          ตั้งรหัสผ่านใหม่
        </h1>
        <p className="mt-1.5 text-sm text-[var(--td-muted)]">
          กำหนดรหัสผ่านใหม่ที่ปลอดภัยสำหรับบัญชีตอบดีของคุณ
        </p>
      </header>

      {state?.error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--status-error-text)]/30 bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-error-text)]"
        >
          {state.error}
        </div>
      )}

      <div className="block text-sm font-medium text-[var(--td-ink)]">
        <label htmlFor="reset-password" className="mb-1.5 block">
          รหัสผ่านใหม่
        </label>
        <div className="relative">
          <input
            id="reset-password"
            type={showPassword ? 'text' : 'password'}
            name="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="กรอกรหัสผ่านใหม่"
            aria-describedby="reset-password-rules"
            className="h-11 w-full rounded-xl border border-[var(--td-field)] bg-[var(--td-surface)] pl-3.5 pr-11 text-base sm:text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)]"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
            style={{ minHeight: 36, paddingBlock: 0 }}
            className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--td-muted)] transition hover:bg-[var(--td-canvas)] hover:text-[var(--td-ink)]"
          >
            {showPassword ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        </div>

        <ul
          id="reset-password-rules"
          aria-live="polite"
          className="mt-2 space-y-1.5 rounded-xl border border-[var(--td-line)] bg-[var(--td-canvas)] px-3 py-2.5 text-xs font-normal"
        >
          {checks.map((rule) => (
            <li
              key={rule.id}
              className={`flex items-center gap-2 transition-colors ${
                rule.met
                  ? 'font-medium text-[var(--td-emerald-hover)]'
                  : 'text-[var(--td-muted)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                  rule.met
                    ? 'border-[var(--td-emerald)] bg-[var(--td-emerald)] text-white'
                    : 'border-[var(--td-field)] bg-[var(--td-surface)] text-transparent'
                }`}
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 13l4 4L19 7" />
                </svg>
              </span>
              <span>{rule.label}</span>
            </li>
          ))}
        </ul>
      </div>

      <label className="block text-sm font-medium text-[var(--td-ink)]">
        <span className="mb-1.5 block">ยืนยันรหัสผ่านใหม่</span>
        <input
          type={showPassword ? 'text' : 'password'}
          name="confirmPassword"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
          className="h-11 w-full rounded-xl border border-[var(--td-field)] bg-[var(--td-surface)] px-3.5 text-base sm:text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)]"
        />
        {confirmPassword.length > 0 && password !== confirmPassword && (
          <span className="mt-1 block text-xs font-medium text-[var(--status-error-text)]">
            รหัสผ่านทั้งสองช่องยังไม่ตรงกัน
          </span>
        )}
      </label>

      <button
        type="submit"
        disabled={!canSubmit}
        className={`flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold transition-colors ${
          canSubmit
            ? 'bg-[var(--td-emerald)] text-white hover:bg-[var(--td-emerald-hover)]'
            : 'cursor-not-allowed bg-[var(--td-surface-alt)] text-[var(--td-muted)]'
        }`}
      >
        {isPending ? 'กำลังบันทึกรหัสผ่าน...' : 'บันทึกรหัสผ่านใหม่'}
      </button>
    </form>
  );
}
