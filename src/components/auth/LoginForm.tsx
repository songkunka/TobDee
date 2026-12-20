'use client';

import { useActionState, useState } from 'react';
import { authCallbackUrl } from '@/lib/routing';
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
        'ยังเชื่อมต่อ Google ไม่ได้ กรุณาลองใหม่ภายหลัง',
      );
      return;
    }

    try {
      setOauthPending(true);
      const supabase = createSupabaseBrowserClient();
      const redirectTo = authCallbackUrl(window.location.origin, nextPath);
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
        <header className="text-center">
          <h1>เข้าสู่ระบบตอบดี</h1>
          <p className="td-muted mt-2">เลือกวิธีเข้าสู่ระบบเพื่อใช้บัญชี TobDee ของคุณ</p>
        </header>

        {socialNotice && (
          <div role="alert" className="mt-4 rounded-xl bg-[#f3f4f6] px-3.5 py-2.5 text-sm text-[#374151]">
            {socialNotice}
          </div>
        )}

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            disabled={oauthPending}
            onClick={handleGoogleOAuth}
            className="flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-[#e6efeb] px-4 text-sm font-medium text-[#1d2b26] transition hover:bg-[#e5e5e5] disabled:opacity-60"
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
            onClick={() => {
              setSocialNotice(null);
              setStep('enter-email');
            }}
            className="td-primary w-full"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M2 12C2 8.22876 2 6.34315 3.17157 5.17157C4.34315 4 6.22876 4 10 4H14C17.7712 4 19.6569 4 20.8284 5.17157C22 6.34315 22 8.22876 22 12C22 15.7712 22 17.6569 20.8284 18.8284C19.6569 20 17.7712 20 14 20H10C6.22876 20 4.34315 20 3.17157 18.8284C2 17.6569 2 15.7712 2 12Z" />
              <path d="M6 8L8.1589 9.79908C9.99553 11.3296 10.9139 12.0949 12 12.0949C13.0861 12.0949 14.0045 11.3296 15.8411 9.79908L18 8" strokeLinecap="round" />
            </svg>
            <span>ลงชื่อเข้าใช้ด้วยอีเมล</span>
          </button>
          <p className="text-center text-sm text-[#4b6359]">Facebook และ Apple ยังไม่เปิดใช้งาน</p>
        </div>

        <p className="mt-4 text-center">
          ยังไม่มีบัญชี? <Link href={"/register?next=" + encodeURIComponent(nextPath)} className="td-link">สมัครสมาชิก</Link>
        </p>
        <p className="mt-3 text-center text-sm leading-relaxed text-[#4b6359] [text-wrap:balance]">
          อ่าน{' '}
          <Link href="/terms" className="font-semibold text-[#1d2b26] underline">
            ข้อกำหนดการใช้บริการ
          </Link>
          {' '}
          และ{' '}
          <Link href="/privacy" className="font-semibold text-[#1d2b26] underline">
            นโยบายความเป็นส่วนตัว
          </Link>{' '}
          ของตอบดี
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
        <h1 className="text-[22px] font-bold tracking-tight text-[#1d2b26]">{authMode === 'register' ? 'สมัครสมาชิกตอบดี' : 'เข้าสู่ระบบด้วยอีเมล'}</h1>

        <label className="block text-sm font-medium text-[#374151]">
          <span className="mb-1.5 block">อีเมล</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={emailValue}
            onChange={(e) => setEmailValue(e.target.value)}
            placeholder="you@mail.com"
            className="h-11 w-full rounded-xl border border-[#85968e] bg-white px-3.5 text-sm text-[#1d2b26] focus:border-[#147a63]"
          />
        </label>

        <div className="space-y-2.5 pt-1">
          <button
            type="submit"
            disabled={!canContinueEmail}
            className={`flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold text-white transition ${
              canContinueEmail
                ? 'bg-[#147a63] hover:bg-[#106551]'
                : 'cursor-not-allowed bg-[#596b64]'
            }`}
          >
            ไปต่อ
          </button>

          <button
            type="button"
            onClick={() => setStep('options')}
            className="flex h-11 w-full items-center justify-center rounded-full bg-[#e6efeb] text-sm font-semibold text-[#1d2b26] transition hover:bg-[#e5e5e5]"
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
      <div className="flex rounded-full bg-[#e6efeb] p-1">
        <button
          type="button"
          aria-pressed={authMode === 'login'}
          onClick={() => setAuthMode('login')}
          className={`flex-1 rounded-full py-2 text-sm font-semibold transition ${
            authMode === 'login'
              ? 'bg-white text-[#1d2b26] shadow-sm'
              : 'text-[#4b6359] hover:text-[#1d2b26]'
          }`}
        >
          เข้าสู่ระบบ
        </button>
        <button
          type="button"
          aria-pressed={authMode === 'register'}
          onClick={() => setAuthMode('register')}
          className={`flex-1 rounded-full py-2 text-sm font-semibold transition ${
            authMode === 'register'
              ? 'bg-white text-[#1d2b26] shadow-sm'
              : 'text-[#4b6359] hover:text-[#1d2b26]'
          }`}
        >
          สมัครสมาชิก
        </button>
      </div>

      {configReason === 'supabase_not_configured' && (
        <div
          className="rounded-xl border border-[#f3dcc6] bg-[#fff4db] px-3.5 py-2.5 text-sm text-[#8a5600]"
          role="alert"
        >
          ระบบบัญชียังไม่พร้อมให้บริการ กรุณาลองใหม่ภายหลัง
        </div>
      )}

      {authMode === 'login' ? (
        <form action={loginFormAction} className="space-y-4">
          <input type="hidden" name="next" value={nextPath} />

          <h1 className="text-[22px] font-bold tracking-tight text-[#1d2b26]">
            เข้าสู่ระบบด้วยอีเมล
          </h1>

          {loginState?.error && (
            <div
              role="alert"
              className="rounded-xl border border-[#f5c2c0] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-error-text)]"
            >
              {loginState.error}
            </div>
          )}

          <label className="block text-sm font-medium text-[#374151]">
            <span className="mb-1.5 block">อีเมล</span>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              value={emailValue}
              onChange={(e) => setEmailValue(e.target.value)}
              placeholder="you@mail.com"
              className="h-11 w-full rounded-xl border border-[#85968e] bg-white px-3.5 text-sm text-[#1d2b26] focus:border-[#147a63]"
            />
          </label>

          <label className="block text-sm font-medium text-[#374151]">
            <span className="mb-1.5 block">รหัสผ่าน</span>
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
              value={passwordValue}
              onChange={(e) => setPasswordValue(e.target.value)}
              placeholder="••••••••"
              className="h-11 w-full rounded-xl border border-[#85968e] bg-white px-3.5 text-sm text-[#1d2b26] focus:border-[#147a63]"
            />
          </label>

          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={isLoginPending || !canSubmitLogin}
              className={`flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold text-white transition ${
                canSubmitLogin && !isLoginPending
                  ? 'bg-[#147a63] hover:bg-[#106551]'
                  : 'cursor-not-allowed bg-[#596b64]'
              }`}
            >
              {isLoginPending ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
            </button>

            <button
              type="button"
              onClick={() => setStep('enter-email')}
              className="flex h-11 w-full items-center justify-center rounded-full bg-[#e6efeb] text-sm font-semibold text-[#1d2b26] transition hover:bg-[#e5e5e5]"
            >
              ย้อนกลับ
            </button>
          </div>
        </form>
      ) : (
        <form action={registerFormAction} className="space-y-3.5">
          <input type="hidden" name="next" value={nextPath} />
          <h1 className="text-[22px] font-bold tracking-tight text-[#1d2b26]">
            สร้างบัญชีใหม่
          </h1>

          {registerState?.error && (
            <div
              role="alert"
              className="rounded-xl border border-[#f5c2c0] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-error-text)]"
            >
              {registerState.error}
            </div>
          )}

          {registerState?.success && (
            <div
              role="status"
              className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] px-3.5 py-2.5 text-sm font-medium text-[#166534]"
            >
              {registerState.success}
            </div>
          )}

          <label className="block text-sm font-medium text-[#374151]">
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
              className="h-11 w-full rounded-xl border border-[#85968e] bg-white px-3.5 text-sm text-[#1d2b26] focus:border-[#147a63]"
            />
          </label>

          <label className="block text-sm font-medium text-[#374151]">
            <span className="mb-1.5 block">อีเมล</span>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              value={emailValue}
              onChange={(e) => setEmailValue(e.target.value)}
              placeholder="you@mail.com"
              className="h-11 w-full rounded-xl border border-[#85968e] bg-white px-3.5 text-sm text-[#1d2b26] focus:border-[#147a63]"
            />
          </label>

          <label className="block text-sm font-medium text-[#374151]">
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
              className="h-11 w-full rounded-xl border border-[#85968e] bg-white px-3.5 text-sm text-[#1d2b26] focus:border-[#147a63]"
            />
          </label>

          <div className="space-y-2 pt-1 text-sm text-[#4b5563]">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                name="acceptTerms"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5 rounded border-[#85968e]"
              />
              <span>
                ยอมรับ{' '}
                <Link href="/terms" className="font-medium text-[#1d2b26] underline">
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
                className="mt-0.5 rounded border-[#85968e]"
              />
              <span>
                รับทราบ{' '}
                <Link href="/privacy" className="font-medium text-[#1d2b26] underline">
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
                className="mt-0.5 rounded border-[#85968e]"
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
                  ? 'bg-[#147a63] hover:bg-[#106551]'
                  : 'cursor-not-allowed bg-[#596b64]'
              }`}
            >
              {isRegisterPending ? 'กำลังสร้างบัญชี...' : 'สร้างบัญชี'}
            </button>

            <button
              type="button"
              onClick={() => setStep('enter-email')}
              className="flex h-11 w-full items-center justify-center rounded-full bg-[#e6efeb] text-sm font-semibold text-[#1d2b26] transition hover:bg-[#e5e5e5]"
            >
              ย้อนกลับ
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
