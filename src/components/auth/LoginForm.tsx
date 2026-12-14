'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import {
  loginAction,
  registerAction,
  type AuthActionState,
} from '@/features/auth/actions';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { getSupabasePublicEnv } from '@/lib/supabase/env';

interface LoginFormProps {
  nextPath: string;
  configReason?: string;
  initialMode?: 'login' | 'register';
}

const initialState: AuthActionState = {};

export function LoginForm({
  nextPath,
  configReason,
  initialMode = 'login',
}: LoginFormProps) {
  const [step, setStep] = useState<'options' | 'enter-email' | 'credentials'>(
    initialMode === 'register' ? 'enter-email' : 'options',
  );
  const [authMode, setAuthMode] = useState<'login' | 'register'>(initialMode);
  const [showVersionHint, setShowVersionHint] = useState(false);

  // Email wizard state
  const [emailValue, setEmailValue] = useState('');
  const [passwordValue, setPasswordValue] = useState('');

  // Register extra fields
  const [regName, setRegName] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(true);
  const [acknowledgePrivacy, setAcknowledgePrivacy] = useState(true);
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  const [socialNotice, setSocialNotice] = useState<string | null>(null);
  const [oauthPending, setOauthPending] = useState(false);

  const [loginState, loginFormAction, isLoginPending] = useActionState(
    loginAction,
    initialState,
  );
  const [registerState, registerFormAction, isRegisterPending] = useActionState(
    registerAction,
    initialState,
  );

  const handleGoogleOAuth = async () => {
    setSocialNotice(null);
    const env = getSupabasePublicEnv();
    if (!env) {
      setSocialNotice(
        'ยังไม่ได้ตั้งค่า Supabase ใน .env.local — กรุณาตั้งค่าก่อน หรือกด “ลงชื่อเข้าใช้ด้วยอีเมล”',
      );
      return;
    }

    try {
      setOauthPending(true);
      const supabase = createSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      if (error) {
        setSocialNotice(`ไม่สามารถเชื่อมต่อ Google OAuth ได้: ${error.message}`);
        setOauthPending(false);
      }
    } catch {
      setSocialNotice('เกิดข้อผิดพลาดในการเชื่อมต่อ Google OAuth');
      setOauthPending(false);
    }
  };

  const activeError =
    authMode === 'login' ? loginState?.error : registerState?.error;

  if (
    step === 'options' &&
    !activeError &&
    !registerState?.success &&
    configReason !== 'supabase_not_configured'
  ) {
    return (
      <div>
        <header>
          <h1 className="text-[22px] font-bold tracking-tight text-[#111315]">
            Welcome to fastwork
          </h1>
          <div className="relative mt-1">
            <button
              type="button"
              onClick={() => setShowVersionHint((prev) => !prev)}
              aria-expanded={showVersionHint}
              className="inline-flex items-center gap-1.5 text-xs text-[#6b7280] transition hover:text-[#374151]"
            >
              <span>Suggestions for the old fastwork version</span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 17V11" strokeLinecap="round" />
                <path d="M12 8H12.0001" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {showVersionHint && (
              <div className="mt-2 rounded-xl border border-[#e5e7eb] bg-[#f9fafb] px-3 py-2 text-[11px] leading-relaxed text-[#4b5563]">
                เลือกวิธีเข้าสู่ระบบด้านล่างเพื่อเข้าใช้งานบัญชีของคุณหรือเริ่มต้นสร้างบัญชีใหม่
              </div>
            )}
          </div>
        </header>

        {socialNotice && (
          <div className="mt-4 rounded-xl bg-[#f3f4f6] px-3.5 py-2.5 text-xs text-[#374151]">
            {socialNotice}
          </div>
        )}

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            disabled={oauthPending}
            onClick={handleGoogleOAuth}
            className="flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-[#efefef] px-4 text-[13px] font-medium text-[#111315] transition hover:bg-[#e5e5e5] disabled:opacity-60"
          >
            <svg width="16" height="16" viewBox="0 0 488 512" fill="currentColor" aria-hidden="true">
              <path d="M488 261.8C488 403.3 391.1 504 248 504 110.8 504 0 393.2 0 256S110.8 8 248 8c66.8 0 123 24.5 166.3 64.9l-67.5 64.9C258.5 52.6 94.3 116.6 94.3 256c0 86.5 69.1 156.6 153.7 156.6 98.2 0 135-70.4 140.8-106.9H248v-85.3h236.1c2.3 12.7 3.9 24.9 3.9 41.4z" />
            </svg>
            <span>
              {oauthPending ? 'กำลังเชื่อมต่อไป Google...' : 'ลงชื่อเข้าใช้ด้วย Google'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setSocialNotice(
                'Facebook OAuth ยังไม่เปิดใช้งาน — กรุณาใช้ Google หรือลงชื่อเข้าใช้ด้วยอีเมล',
              )
            }
            className="flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-[#efefef] px-4 text-[13px] font-medium text-[#111315] transition hover:bg-[#e5e5e5]"
          >
            <svg width="15" height="15" viewBox="0 0 320 512" fill="currentColor" aria-hidden="true">
              <path d="M80 299.3l0 212.7 116 0 0-212.7 86.5 0 18-97.8-104.5 0 0-34.6c0-51.7 20.3-71.5 72.7-71.5 16.3 0 29.4 .4 37 1.2l0-88.7C291.4 4 256.4 0 236.2 0 129.3 0 80 50.5 80 159.4l0 42.1-66 0 0 97.8 66 0z" />
            </svg>
            <span>ลงชื่อเข้าใช้ด้วย Facebook</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setSocialNotice(
                'Apple Sign In ยังไม่เปิดใช้งาน — กรุณาใช้ Google หรือลงชื่อเข้าใช้ด้วยอีเมล',
              )
            }
            className="flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-[#efefef] px-4 text-[13px] font-medium text-[#111315] transition hover:bg-[#e5e5e5]"
          >
            <svg width="16" height="16" viewBox="0 0 384 512" fill="currentColor" aria-hidden="true">
              <path d="M319.1 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7-55.8 .9-115.1 44.5-115.1 133.2 0 26.2 4.8 53.3 14.4 81.2 12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zM262.5 104.5c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
            </svg>
            <span>ลงชื่อเข้าใช้ด้วย Apple</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSocialNotice(null);
              setStep('enter-email');
            }}
            className="flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-[#efefef] px-4 text-[13px] font-medium text-[#111315] transition hover:bg-[#e5e5e5]"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M2 12C2 8.22876 2 6.34315 3.17157 5.17157C4.34315 4 6.22876 4 10 4H14C17.7712 4 19.6569 4 20.8284 5.17157C22 6.34315 22 8.22876 22 12C22 15.7712 22 17.6569 20.8284 18.8284C19.6569 20 17.7712 20 14 20H10C6.22876 20 4.34315 20 3.17157 18.8284C2 17.6569 2 15.7712 2 12Z" />
              <path d="M6 8L8.1589 9.79908C9.99553 11.3296 10.9139 12.0949 12 12.0949C13.0861 12.0949 14.0045 11.3296 15.8411 9.79908L18 8" strokeLinecap="round" />
            </svg>
            <span>ลงชื่อเข้าใช้ด้วยอีเมล</span>
          </button>
        </div>

        <p className="mt-5 text-center text-[11px] leading-relaxed text-[#6b7280]">
          เมื่อไปต่อ ถือว่าคุณยอมรับ{' '}
          <Link href="/terms" className="font-semibold text-[#111315] underline">
            ข้อกำหนดการใช้บริการ
          </Link>
          <br />
          และ{' '}
          <Link href="/privacy" className="font-semibold text-[#111315] underline">
            นโยบายความเป็นส่วนตัว
          </Link>{' '}
          ของ fastwork
        </p>
      </div>
    );
  }

  if (
    step === 'enter-email' &&
    !activeError &&
    !registerState?.success &&
    configReason !== 'supabase_not_configured'
  ) {
    const canContinueEmail = emailValue.trim().includes('@');

    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!canContinueEmail) return;
          setStep('credentials');
        }}
        className="space-y-4"
      >
        <h1 className="text-[22px] font-bold tracking-tight text-[#111315]">ใส่อีเมล</h1>

        <label className="block text-xs font-medium text-[#374151]">
          <span className="mb-1.5 block">อีเมล</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={emailValue}
            onChange={(e) => setEmailValue(e.target.value)}
            placeholder="you@mail.com"
            className="h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3.5 text-sm text-[#111315] outline-none focus:border-[#111315]"
          />
        </label>

        <div className="space-y-2.5 pt-1">
          <button
            type="submit"
            disabled={!canContinueEmail}
            className={`flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold text-white transition ${
              canContinueEmail
                ? 'bg-[#111315] hover:bg-[#23272e]'
                : 'cursor-not-allowed bg-[#9ca3af]'
            }`}
          >
            ไปต่อ
          </button>

          <button
            type="button"
            onClick={() => setStep('options')}
            className="flex h-11 w-full items-center justify-center rounded-full bg-[#efefef] text-sm font-semibold text-[#111315] transition hover:bg-[#e5e5e5]"
          >
            ย้อนกลับ
          </button>
        </div>
      </form>
    );
  }

  const canSubmitLogin = emailValue.trim().length > 0 && passwordValue.length > 0;
  const canSubmitRegister =
    regName.trim().length >= 2 &&
    emailValue.trim().includes('@') &&
    passwordValue.length >= 8 &&
    acceptTerms &&
    acknowledgePrivacy;

  return (
    <div className="space-y-4">
      <div className="flex rounded-full bg-[#efefef] p-1">
        <button
          type="button"
          onClick={() => setAuthMode('login')}
          className={`flex-1 rounded-full py-2 text-xs font-semibold transition ${
            authMode === 'login'
              ? 'bg-white text-[#111315] shadow-sm'
              : 'text-[#6b7280] hover:text-[#111315]'
          }`}
        >
          เข้าสู่ระบบ
        </button>
        <button
          type="button"
          onClick={() => setAuthMode('register')}
          className={`flex-1 rounded-full py-2 text-xs font-semibold transition ${
            authMode === 'register'
              ? 'bg-white text-[#111315] shadow-sm'
              : 'text-[#6b7280] hover:text-[#111315]'
          }`}
        >
          สมัครสมาชิก
        </button>
      </div>

      {configReason === 'supabase_not_configured' && (
        <div
          className="rounded-xl border border-[#f3dcc6] bg-[#fff4db] px-3.5 py-2.5 text-xs text-[#8a5600]"
          role="alert"
        >
          ยังไม่ได้ตั้งค่า Supabase ในไฟล์ <code>.env.local</code> จึงยังไม่สามารถเข้าสู่ระบบหรือสมัครสมาชิกจริงได้
        </div>
      )}

      {authMode === 'login' ? (
        <form action={loginFormAction} className="space-y-4">
          <input type="hidden" name="next" value={nextPath} />

          <h1 className="text-[22px] font-bold tracking-tight text-[#111315]">
            เข้าสู่ระบบด้วยอีเมล
          </h1>

          {loginState?.error && (
            <div
              role="alert"
              className="rounded-xl border border-[#f5c2c0] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-error-text)]"
            >
              {loginState.error}
            </div>
          )}

          <label className="block text-xs font-medium text-[#374151]">
            <span className="mb-1.5 block">อีเมล</span>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              value={emailValue}
              onChange={(e) => setEmailValue(e.target.value)}
              placeholder="you@mail.com"
              className="h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3.5 text-sm text-[#111315] outline-none focus:border-[#111315]"
            />
          </label>

          <label className="block text-xs font-medium text-[#374151]">
            <span className="mb-1.5 block">รหัสผ่าน</span>
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
              value={passwordValue}
              onChange={(e) => setPasswordValue(e.target.value)}
              placeholder="••••••••"
              className="h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3.5 text-sm text-[#111315] outline-none focus:border-[#111315]"
            />
          </label>

          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={isLoginPending || !canSubmitLogin}
              className={`flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold text-white transition ${
                canSubmitLogin && !isLoginPending
                  ? 'bg-[#111315] hover:bg-[#23272e]'
                  : 'cursor-not-allowed bg-[#9ca3af]'
              }`}
            >
              {isLoginPending ? 'กำลังตรวจสอบ...' : 'ไปต่อ'}
            </button>

            <button
              type="button"
              onClick={() => setStep('enter-email')}
              className="flex h-11 w-full items-center justify-center rounded-full bg-[#efefef] text-sm font-semibold text-[#111315] transition hover:bg-[#e5e5e5]"
            >
              ย้อนกลับ
            </button>
          </div>
        </form>
      ) : (
        <form action={registerFormAction} className="space-y-3.5">
          <h1 className="text-[22px] font-bold tracking-tight text-[#111315]">
            สร้างบัญชีใหม่
          </h1>

          {registerState?.error && (
            <div
              role="alert"
              className="rounded-xl border border-[#f5c2c0] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-error-text)]"
            >
              {registerState.error}
            </div>
          )}

          {registerState?.success && (
            <div
              role="status"
              className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] px-3.5 py-2.5 text-xs font-medium text-[#166534]"
            >
              {registerState.success}
            </div>
          )}

          <label className="block text-xs font-medium text-[#374151]">
            <span className="mb-1.5 block">ชื่อที่แสดง</span>
            <input
              type="text"
              name="displayName"
              required
              minLength={2}
              autoComplete="name"
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              placeholder="เช่น สมชาย ใจดี"
              className="h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3.5 text-sm text-[#111315] outline-none focus:border-[#111315]"
            />
          </label>

          <label className="block text-xs font-medium text-[#374151]">
            <span className="mb-1.5 block">อีเมล</span>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              value={emailValue}
              onChange={(e) => setEmailValue(e.target.value)}
              placeholder="you@mail.com"
              className="h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3.5 text-sm text-[#111315] outline-none focus:border-[#111315]"
            />
          </label>

          <label className="block text-xs font-medium text-[#374151]">
            <span className="mb-1.5 block">รหัสผ่าน (อย่างน้อย 8 ตัวอักษร)</span>
            <input
              type="password"
              name="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={passwordValue}
              onChange={(e) => setPasswordValue(e.target.value)}
              placeholder="••••••••"
              className="h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3.5 text-sm text-[#111315] outline-none focus:border-[#111315]"
            />
          </label>

          <div className="space-y-2 pt-1 text-xs text-[#4b5563]">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                name="acceptTerms"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5 rounded border-[#d1d5db]"
              />
              <span>
                ยอมรับ{' '}
                <Link href="/terms" className="font-medium text-[#111315] underline">
                  ข้อกำหนดการใช้บริการ
                </Link>
              </span>
            </label>

            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                name="acknowledgePrivacy"
                checked={acknowledgePrivacy}
                onChange={(e) => setAcknowledgePrivacy(e.target.checked)}
                className="mt-0.5 rounded border-[#d1d5db]"
              />
              <span>
                รับทราบ{' '}
                <Link href="/privacy" className="font-medium text-[#111315] underline">
                  นโยบายความเป็นส่วนตัว (PDPA)
                </Link>
              </span>
            </label>

            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                name="marketingOptIn"
                checked={marketingOptIn}
                onChange={(e) => setMarketingOptIn(e.target.checked)}
                className="mt-0.5 rounded border-[#d1d5db]"
              />
              <span>รับข่าวสารและแบบสอบถามแนะนำทางอีเมล (ไม่บังคับ)</span>
            </label>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={isRegisterPending || !canSubmitRegister}
              className={`flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold text-white transition ${
                canSubmitRegister && !isRegisterPending
                  ? 'bg-[#111315] hover:bg-[#23272e]'
                  : 'cursor-not-allowed bg-[#9ca3af]'
              }`}
            >
              {isRegisterPending ? 'กำลังสร้างบัญชี...' : 'สร้างบัญชี'}
            </button>

            <button
              type="button"
              onClick={() => setStep('enter-email')}
              className="flex h-11 w-full items-center justify-center rounded-full bg-[#efefef] text-sm font-semibold text-[#111315] transition hover:bg-[#e5e5e5]"
            >
              ย้อนกลับ
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
