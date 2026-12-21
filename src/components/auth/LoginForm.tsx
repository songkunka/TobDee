'use client';

import { useActionState, useState } from 'react';
import { authCallbackUrl } from '@/lib/routing';
import Link from 'next/link';
import {
  loginAction,
  registerAction,
  type AuthActionState,
} from '@/features/auth/actions';
import { getSupabasePublicEnv } from '@/lib/supabase/env';
import { evaluateBirthDateEligibility } from '@/modules/profiles/completion';

interface LoginFormProps {
  nextPath: string;
  configReason?: string;
  initialMode?: 'login' | 'register';
}

type SocialProvider = 'google' | 'facebook' | 'apple';

const SOCIAL_PROVIDERS: Array<{ id: SocialProvider; label: string }> = [
  { id: 'google', label: 'Google' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'apple', label: 'Apple' },
];

function SocialIcon({ provider }: { provider: SocialProvider }) {
  if (provider === 'google') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path fill="#FBBC05" d="M5.84 14.09a6.97 6.97 0 0 1 0-4.18V7.07H2.18A10.99 10.99 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
      </svg>
    );
  }
  if (provider === 'facebook') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#1877F2" d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07c0 6.02 4.39 11.01 10.13 11.93v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.96h-1.51c-1.49 0-1.96.93-1.96 1.88v2.27h3.33l-.53 3.49h-2.8V24C19.61 23.08 24 18.09 24 12.07z" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="var(--td-ink)" aria-hidden="true">
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  );
}

const initialState: AuthActionState = {};

export function LoginForm({
  nextPath,
  configReason,
  initialMode = 'login',
}: LoginFormProps) {
  const [step, setStep] = useState<'options' | 'credentials'>(
    initialMode === 'register' ? 'credentials' : 'options',
  );
  const [authMode, setAuthMode] = useState<'login' | 'register'>(initialMode);

  const [emailValue, setEmailValue] = useState('');
  const [passwordValue, setPasswordValue] = useState('');

  // Register extra fields
  const [regName, setRegName] = useState('');
  const [regBirthDate, setRegBirthDate] = useState('');
  const [activeSocial, setActiveSocial] = useState<SocialProvider | null>(null);

  const dobCheck = regBirthDate ? evaluateBirthDateEligibility(regBirthDate) : null;
  const dobBlocked = Boolean(dobCheck && (!dobCheck.valid || !dobCheck.eligible));

  const [socialNotice, setSocialNotice] = useState<string | null>(null);
  const [oauthPending, setOauthPending] = useState<SocialProvider | null>(null);

  const [loginState, loginFormAction, isLoginPending] = useActionState(
    loginAction,
    initialState,
  );
  const [registerState, registerFormAction, isRegisterPending] = useActionState(
    registerAction,
    initialState,
  );

  const unavailable = configReason === 'supabase_not_configured';
  const pending = isLoginPending || isRegisterPending;
  function selectMode(mode: 'login' | 'register') {
    if (mode === authMode) return;
    setPasswordValue('');
    setAuthMode(mode);
  }

  function showOptions() {
    setPasswordValue('');
    setAuthMode('login');
    setStep('options');
  }

  const handleSocialOAuth = async (provider: SocialProvider) => {
    const label = SOCIAL_PROVIDERS.find((p) => p.id === provider)?.label ?? provider;
    setSocialNotice(null);
    const env = getSupabasePublicEnv();
    if (!env) {
      setSocialNotice(`ไม่สามารถเชื่อมต่อกับ ${label} ได้ในขณะนี้ กรุณาเข้าสู่ระบบด้วยอีเมล`);
      return;
    }

    try {
      setOauthPending(provider);
      const { createSupabaseBrowserClient } = await import('@/lib/supabase/browser');
      const supabase = createSupabaseBrowserClient();
      const redirectTo = authCallbackUrl(window.location.origin, nextPath);
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo },
      });
      if (error) {
        setSocialNotice(`ไม่สามารถเชื่อมต่อกับ ${label} ได้ในขณะนี้ กรุณาลองอีกครั้งหรือเข้าสู่ระบบด้วยอีเมล`);
        setOauthPending(null);
      }
    } catch {
      setSocialNotice(`ไม่สามารถเชื่อมต่อกับ ${label} ได้ในขณะนี้ กรุณาลองอีกครั้งหรือเข้าสู่ระบบด้วยอีเมล`);
      setOauthPending(null);
    }
  };

  if (step === 'options' && !unavailable) {
    return (
      <div>
        <header className="text-center">
          <h1 className="text-[24px] font-bold tracking-tight text-[var(--td-ink)]">เข้าสู่ระบบตอบดี</h1>
          <p className="mt-1.5 text-sm text-[var(--td-muted)]">
            ใช้บัญชีเดียวสำหรับตอบแบบสอบถามและสร้างโครงการ
          </p>
        </header>

        {socialNotice && (
          <div role="alert" className="mt-4 rounded-xl border border-[var(--td-line)] bg-[#f4f8f6] px-3.5 py-2.5 text-sm text-[var(--td-ink)]">
            {socialNotice}
          </div>
        )}

        <div className="mt-6 space-y-2.5">
          {SOCIAL_PROVIDERS.map(({ id, label }) => {
            const expanded = activeSocial === id;
            const loading = oauthPending === id;
            return (
              <div key={id} className="space-y-2">
                <button
                  type="button"
                  disabled={oauthPending !== null}
                  aria-expanded={expanded}
                  onClick={() => {
                    setSocialNotice(null);
                    setActiveSocial(expanded ? null : id);
                  }}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-full border border-[var(--td-line)] bg-white px-4 text-sm font-semibold text-[var(--td-ink)] transition hover:border-[var(--td-tint-line)] hover:bg-[#f4faf7] disabled:opacity-60"
                >
                  <SocialIcon provider={id} />
                  <span>{loading ? `กำลังเชื่อมต่อไป ${label}...` : `เข้าสู่ระบบด้วย ${label}`}</span>
                </button>
                {expanded && (
                  <form
                    className="space-y-3 rounded-2xl border border-[#c6dbd2] bg-[#f8fcfa] p-4 text-sm"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void handleSocialOAuth(id);
                    }}
                  >
                    <p className="text-[var(--td-ink)]">
                      {label} จะให้คุณเลือกบัญชีและตรวจสอบข้อมูลที่แชร์กับตอบดี ระบบจะสร้างบัญชีให้อัตโนมัติเมื่อใช้งานครั้งแรก
                    </p>
                    <AccountChecks />
                    <button type="submit" disabled={oauthPending !== null} className="td-primary w-full">
                      {loading ? 'กำลังเชื่อมต่อ…' : `ดำเนินการต่อด้วย ${label}`}
                    </button>
                  </form>
                )}
              </div>
            );
          })}

          <div className="relative flex items-center py-2" aria-hidden="true">
            <span className="h-px flex-1 bg-[var(--td-line)]" />
            <span className="px-3 text-xs font-medium text-[var(--td-muted)]">หรือ</span>
            <span className="h-px flex-1 bg-[var(--td-line)]" />
          </div>

          <button
            type="button"
            disabled={oauthPending !== null}
            onClick={() => {
              setSocialNotice(null);
              setActiveSocial(null);
              setStep('credentials');
            }}
            className="td-primary min-h-[46px] w-full"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path d="M2 12C2 8.22876 2 6.34315 3.17157 5.17157C4.34315 4 6.22876 4 10 4H14C17.7712 4 19.6569 4 20.8284 5.17157C22 6.34315 22 8.22876 22 12C22 15.7712 22 17.6569 20.8284 18.8284C19.6569 20 17.7712 20 14 20H10C6.22876 20 4.34315 20 3.17157 18.8284C2 17.6569 2 15.7712 2 12Z" />
              <path d="M6 8L8.1589 9.79908C9.99553 11.3296 10.9139 12.0949 12 12.0949C13.0861 12.0949 14.0045 11.3296 15.8411 9.79908L18 8" strokeLinecap="round" />
            </svg>
            <span>เข้าสู่ระบบด้วยอีเมล</span>
          </button>
        </div>

        <p className="mt-5 text-center text-sm text-[var(--td-muted)]">
          ยังไม่มีบัญชี?{' '}
          <Link href={"/register?next=" + encodeURIComponent(nextPath)} className="font-semibold text-[var(--td-emerald-hover)] underline underline-offset-4 hover:text-[var(--td-emerald)]">
            สมัครสมาชิก
          </Link>
        </p>
        <p className="mt-4 border-t border-[#e8f0ec] pt-4 text-center text-xs leading-relaxed text-[var(--td-muted)] [text-wrap:balance]">
          การเข้าสู่ระบบถือว่าคุณรับทราบ{' '}
          <Link href="/terms" className="font-semibold text-[var(--td-ink)] underline underline-offset-2">
            ข้อกำหนดการใช้บริการ
          </Link>{' '}
          และ{' '}
          <Link href="/privacy" className="font-semibold text-[var(--td-ink)] underline underline-offset-2">
            นโยบายความเป็นส่วนตัว
          </Link>{' '}
          ของตอบดี
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex rounded-full bg-[var(--td-tint)] p-1">
        <button
          type="button"
          aria-pressed={authMode === 'login'}
          disabled={pending}
          onClick={() => selectMode('login')}
          className={`flex-1 rounded-full py-2 text-sm font-semibold transition ${
            authMode === 'login'
              ? 'bg-white text-[var(--td-ink)] shadow-sm'
              : 'text-[var(--td-muted)] hover:text-[var(--td-ink)]'
          }`}
        >
          เข้าสู่ระบบ
        </button>
        <button
          type="button"
          aria-pressed={authMode === 'register'}
          disabled={pending}
          onClick={() => selectMode('register')}
          className={`flex-1 rounded-full py-2 text-sm font-semibold transition ${
            authMode === 'register'
              ? 'bg-white text-[var(--td-ink)] shadow-sm'
              : 'text-[var(--td-muted)] hover:text-[var(--td-ink)]'
          }`}
        >
          สมัครสมาชิก
        </button>
      </div>

      {unavailable && (
        <div
          className="rounded-xl border border-[var(--td-line)] bg-[#f4f8f6] px-3.5 py-2.5 text-sm text-[var(--td-ink)]"
          role="alert"
        >
          ไม่สามารถเชื่อมต่อระบบบัญชีได้ในขณะนี้ กรุณาลองใหม่ภายหลัง
        </div>
      )}

      {authMode === 'login' ? (
        <form action={loginFormAction} className="space-y-4">
          <input type="hidden" name="next" value={nextPath} />

          <h1 className="text-[22px] font-bold tracking-tight text-[var(--td-ink)]">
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

          <label className="block text-sm font-medium text-[var(--td-ink)]">
            <span className="mb-1.5 block">อีเมลที่ใช้สมัคร</span>
            <input
              type="email"
              name="email"
              required
              autoComplete="username"
              autoFocus
              value={emailValue}
              onChange={(e) => setEmailValue(e.target.value)}
              placeholder="name@example.com"
              className="h-11 w-full rounded-xl border border-[var(--td-field)] bg-white px-3.5 text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)]"
            />
          </label>

          <label className="block text-sm font-medium text-[var(--td-ink)]">
            <span className="mb-1.5 block">รหัสผ่าน</span>
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
              value={passwordValue}
              onChange={(e) => setPasswordValue(e.target.value)}
              placeholder="กรอกรหัสผ่านของคุณ"
              className="h-11 w-full rounded-xl border border-[var(--td-field)] bg-white px-3.5 text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)]"
            />
          </label>

          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={pending || unavailable || dobBlocked}
              className={`flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold text-white transition ${
                !pending && !unavailable && !dobBlocked
                  ? 'bg-[var(--td-emerald)] hover:bg-[var(--td-emerald-hover)]'
                  : 'cursor-not-allowed bg-[var(--td-muted)]'
              }`}
            >
              {isLoginPending ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
            </button>
          </div>
        </form>
      ) : (
        <form action={registerFormAction} className="space-y-3.5">
          <input type="hidden" name="next" value={nextPath} />
          <h1 className="text-[22px] font-bold tracking-tight text-[var(--td-ink)]">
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

          <label className="block text-sm font-medium text-[var(--td-ink)]">
            <span className="mb-1.5 block">ชื่อที่แสดง (ใช้นามแฝงได้ 2–100 ตัวอักษร)</span>
            <input
              type="text"
              name="displayName"
              required
              minLength={2}
              autoComplete="nickname"
              maxLength={100}
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              placeholder="เช่น ใบชา"
              className="h-11 w-full rounded-xl border border-[var(--td-field)] bg-white px-3.5 text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)]"
            />
          </label>

          <label className="block text-sm font-medium text-[var(--td-ink)]">
            <span className="mb-1.5 block">วัน/เดือน/ปีเกิด (ค.ศ.)</span>
            <input
              type="date"
              name="birthDate"
              required
              min="1900-01-01"
              max={new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' }).format(new Date())}
              value={regBirthDate}
              onChange={(e) => setRegBirthDate(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--td-field)] bg-white px-3.5 text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)]"
            />
            <span className="mt-1 block text-xs text-[var(--td-muted)]">
              เปิดรับเฉพาะผู้ที่มีอายุ 18 ปีขึ้นไป และต้องตรงกับข้อมูลบนบัตรประชาชนเมื่อยืนยันตัวตน
            </span>
          </label>

          {dobBlocked && (
            <div
              role="alert"
              className="rounded-xl border border-[#f5c2c0] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-error-text)]"
            >
              {dobCheck?.valid === false
                ? 'กรุณาระบุวัน/เดือน/ปีเกิด (ค.ศ.) ให้ถูกต้อง'
                : 'ขออภัย เว็บไซต์นี้เปิดให้บริการเฉพาะผู้ที่มีอายุ 18 ปีขึ้นไปเท่านั้น'}
            </div>
          )}

          <label className="block text-sm font-medium text-[var(--td-ink)]">
            <span className="mb-1.5 block">อีเมล</span>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              value={emailValue}
              onChange={(e) => setEmailValue(e.target.value)}
              placeholder="name@example.com"
              className="h-11 w-full rounded-xl border border-[var(--td-field)] bg-white px-3.5 text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)]"
            />
          </label>

          <label className="block text-sm font-medium text-[var(--td-ink)]">
            <span className="mb-1.5 block">รหัสผ่าน (อย่างน้อย 8 ตัวอักษร)</span>
            <input
              type="password"
              name="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={passwordValue}
              onChange={(e) => setPasswordValue(e.target.value)}
              placeholder="ตั้งรหัสผ่านอย่างน้อย 8 ตัวอักษร"
              className="h-11 w-full rounded-xl border border-[var(--td-field)] bg-white px-3.5 text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)]"
            />
          </label>

          <AccountChecks />

          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={pending || unavailable || dobBlocked}
              className={`flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold text-white transition ${
                !pending && !unavailable && !dobBlocked
                  ? 'bg-[var(--td-emerald)] hover:bg-[var(--td-emerald-hover)]'
                  : 'cursor-not-allowed bg-[var(--td-muted)]'
              }`}
            >
              {isRegisterPending ? 'กำลังสร้างบัญชี...' : 'สร้างบัญชี'}
            </button>
          </div>
        </form>
      )}
      {!unavailable && (
        <button
          type="button"
          disabled={pending}
          onClick={showOptions}
          className="w-full rounded-full bg-[var(--td-tint)] text-sm font-semibold text-[var(--td-ink)] hover:bg-[var(--td-line)]"
        >
          เลือกวิธีเข้าสู่ระบบ
        </button>
      )}
    </div>
  );
}

function AccountChecks() {
  return (
    <fieldset className="space-y-2 text-sm text-[var(--td-ink)]">
      <legend className="font-semibold">โปรดอ่านและเลือกทั้งสองข้อเพื่อดำเนินการต่อ</legend>
      {[
        ['acceptTerms', 'ฉันยอมรับข้อกำหนดการใช้บริการ', '/terms', 'อ่านข้อกำหนด'],
        ['acknowledgePrivacy', 'ฉันรับทราบประกาศความเป็นส่วนตัว', '/privacy', 'อ่านประกาศ'],
      ].map(([name, label, href, action]) => (
        <div key={name}>
          <label className="flex min-h-9 items-center gap-3">
            <input type="checkbox" name={name} required className="size-5 shrink-0 accent-[var(--td-emerald-hover)]" />
            {label}
          </label>
          <Link href={href} target="_blank" rel="noopener noreferrer"
            className="ml-8 inline-block py-1 font-medium text-[var(--td-emerald-hover)] underline">
            {action} (เปิดแท็บใหม่)
          </Link>
        </div>
      ))}
    </fieldset>
  );
}
