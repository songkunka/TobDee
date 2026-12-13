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
  const [step, setStep] = useState<'options' | 'email'>(
    initialMode === 'register' ? 'email' : 'options',
  );
  const [authMode, setAuthMode] = useState<'login' | 'register'>(initialMode);

  // Login fields
  const [emailValue, setEmailValue] = useState('');
  const [passwordValue, setPasswordValue] = useState('');

  // Register fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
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
        <h1 className="text-[22px] font-bold tracking-tight text-[#111315]">
          Welcome to fastwork
        </h1>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-[#6b7280]">
          <span>Suggestions for the old fastwork version</span>
          <span
            title="เข้าสู่ระบบหรือสมัครสมาชิกด้วยบัญชีของคุณ"
            className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#d1d5db] text-[10px]"
          >
            i
          </span>
        </p>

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
            <span className="text-base font-bold">G</span>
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
            <span className="text-base font-bold">f</span>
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
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
            </svg>
            <span>ลงชื่อเข้าใช้ด้วย Apple</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSocialNotice(null);
              setAuthMode('login');
              setStep('email');
            }}
            className="flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-[#efefef] px-4 text-[13px] font-medium text-[#111315] transition hover:bg-[#e5e5e5]"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              aria-hidden="true"
            >
              <rect x="3" y="5" width="18" height="14" rx="2.5" />
              <path d="m4 7 8 6 8-6" />
            </svg>
            <span>ลงชื่อเข้าใช้ด้วยอีเมล</span>
          </button>
        </div>

        <p className="mt-4 text-center text-xs text-[#6b7280]">
          ยังไม่มีบัญชี?{' '}
          <button
            type="button"
            onClick={() => {
              setSocialNotice(null);
              setAuthMode('register');
              setStep('email');
            }}
            className="font-semibold text-[#111315] underline"
          >
            สมัครสมาชิกด้วยอีเมล →
          </button>
        </p>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-[#6b7280]">
          เมื่อไปต่อ ถือว่าคุณยอมรับ{' '}
          <Link href="/terms" className="font-medium text-[#111315] underline">
            ข้อกำหนดการใช้บริการ
          </Link>{' '}
          และ{' '}
          <Link href="/privacy" className="font-medium text-[#111315] underline">
            นโยบายความเป็นส่วนตัว
          </Link>{' '}
          ของ fastwork
        </p>
      </div>
    );
  }

  const canSubmitLogin = emailValue.trim().length > 0 && passwordValue.length > 0;
  const canSubmitRegister =
    regName.trim().length >= 2 &&
    regEmail.trim().includes('@') &&
    regPassword.length >= 8 &&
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
              onClick={() => setStep('options')}
              className="flex h-11 w-full items-center justify-center rounded-full bg-[#efefef] text-sm font-semibold text-[#111315] transition hover:bg-[#e5e5e5]"
            >
              ย้อนกลับ
            </button>
          </div>
        </form>
      ) : (
        <form action={registerFormAction} className="space-y-3.5">
          <h1 className="text-[22px] font-bold tracking-tight text-[#111315]">
            สร้างบัญชีตอบดี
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
              value={regEmail}
              onChange={(e) => setRegEmail(e.target.value)}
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
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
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
              onClick={() => setStep('options')}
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
