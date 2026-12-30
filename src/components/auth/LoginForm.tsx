'use client';

import { useActionState, useRef, useState } from 'react';
import { authCallbackUrl } from '@/lib/routing';
import Link from 'next/link';
import {
  loginAction,
  registerAction,
  type AuthActionState,
} from '@/features/auth/actions';
import { getSupabasePublicEnv } from '@/lib/supabase/env';
import { evaluatePasswordRules, validateEmailInput } from '@/features/auth/schemas';
import { FieldError } from '@/components/ui/StateBlocks';

interface LoginFormProps {
  nextPath: string;
  configReason?: string;
  initialMode?: 'login' | 'register';
}

type SocialProvider = 'google' | 'facebook';

const SOCIAL_PROVIDERS: Array<{ id: SocialProvider; label: string }> = [
  { id: 'google', label: 'Google' },
  { id: 'facebook', label: 'Facebook' },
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
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#1877F2" d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07c0 6.02 4.39 11.01 10.13 11.93v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.96h-1.51c-1.49 0-1.96.93-1.96 1.88v2.27h3.33l-.53 3.49h-2.8V24C19.61 23.08 24 18.09 24 12.07z" />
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
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordValue, setPasswordValue] = useState('');

  // Register extra fields
  const [regName, setRegName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acknowledgePrivacy, setAcknowledgePrivacy] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const emailInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const passwordChecks = evaluatePasswordRules(passwordValue);
  const passwordReady = passwordChecks.every((rule) => rule.met);
  const consentReady = acceptTerms && acknowledgePrivacy;
  const emailValidationError = validateEmailInput(emailValue);
  const emailValid = emailValidationError === null;
  const nameValidationError =
    regName.trim().length < 2 ? 'กรุณากรอกชื่อที่แสดงอย่างน้อย 2 ตัวอักษร' : null;
  const nameValid = nameValidationError === null;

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

  const loginEmailError =
    emailTouched || submitAttempted
      ? emailValidationError
      : (loginState?.fieldErrors?.email ?? null);
  const registerEmailError =
    emailTouched || submitAttempted
      ? emailValidationError
      : (registerState?.fieldErrors?.email ?? null);
  const registerNameError =
    nameTouched || submitAttempted
      ? nameValidationError
      : (registerState?.fieldErrors?.displayName ?? null);

  function selectMode(mode: 'login' | 'register') {
    if (mode === authMode) return;
    setPasswordValue('');
    setShowPassword(false);
    setAcceptTerms(false);
    setAcknowledgePrivacy(false);
    setEmailTouched(false);
    setNameTouched(false);
    setSubmitAttempted(false);
    setAuthMode(mode);
  }

  function showOptions() {
    setPasswordValue('');
    setShowPassword(false);
    setAcceptTerms(false);
    setAcknowledgePrivacy(false);
    setEmailTouched(false);
    setNameTouched(false);
    setSubmitAttempted(false);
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
        options:
          provider === 'facebook'
            ? {
                redirectTo,
                scopes: 'email,public_profile',
                queryParams: { auth_type: 'rerequest' },
              }
            : { redirectTo },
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
          <div role="alert" className="mt-4 rounded-xl border border-[var(--td-line)] bg-[var(--td-tint)] px-3.5 py-2.5 text-sm text-[var(--td-ink)]">
            {socialNotice}
          </div>
        )}

        <div className="mt-6 space-y-2.5">
          {SOCIAL_PROVIDERS.map(({ id, label }) => {
            const loading = oauthPending === id;
            return (
              <button
                key={id}
                type="button"
                disabled={oauthPending !== null}
                onClick={() => {
                  void handleSocialOAuth(id);
                }}
                className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-full border border-[var(--td-line)] bg-[var(--td-surface)] px-4 text-sm font-semibold text-[var(--td-ink)] transition-colors hover:border-[var(--td-tint-line)] hover:bg-[var(--td-tint)] disabled:opacity-60"
              >
                <SocialIcon provider={id} />
                <span>{loading ? `กำลังเชื่อมต่อไป ${label}...` : `เข้าสู่ระบบด้วย ${label}`}</span>
              </button>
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
          <Link href={"/register?next=" + encodeURIComponent(nextPath)} className="font-semibold text-[var(--td-emerald-ink)] underline underline-offset-4 hover:text-[var(--td-emerald)]">
            สมัครสมาชิก
          </Link>
        </p>
        <p className="mt-4 border-t border-[var(--td-line)] pt-4 text-center text-xs leading-relaxed text-[var(--td-muted)] [text-wrap:balance]">
          การเข้าสู่ระบบถือว่าคุณรับทราบ{' '}
          <Link href="/terms" className="font-semibold text-[var(--td-ink)] underline underline-offset-2">
            ข้อกำหนดการใช้บริการ
          </Link>
          ,{' '}
          <Link href="/privacy" className="font-semibold text-[var(--td-ink)] underline underline-offset-2">
            นโยบายความเป็นส่วนตัว
          </Link>{' '}
          และ{' '}
          <Link href="/ethics" className="font-semibold text-[var(--td-ink)] underline underline-offset-2">
            จริยธรรมการวิจัย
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
          className={`flex-1 rounded-full py-2 text-sm font-semibold transition-colors ${
            authMode === 'login'
              ? 'bg-[var(--td-surface)] text-[var(--td-ink)] shadow-sm'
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
          className={`flex-1 rounded-full py-2 text-sm font-semibold transition-colors ${
            authMode === 'register'
              ? 'bg-[var(--td-surface)] text-[var(--td-ink)] shadow-sm'
              : 'text-[var(--td-muted)] hover:text-[var(--td-ink)]'
          }`}
        >
          สมัครสมาชิก
        </button>
      </div>

      {unavailable && (
        <div
          className="rounded-xl border border-[var(--td-line)] bg-[var(--td-tint)] px-3.5 py-2.5 text-sm text-[var(--td-ink)]"
          role="alert"
        >
          ไม่สามารถเชื่อมต่อระบบบัญชีได้ในขณะนี้ กรุณาลองใหม่ภายหลัง
        </div>
      )}

      {authMode === 'login' ? (
        <form
          action={loginFormAction}
          noValidate
          onSubmit={(e) => {
            if (!emailValid) {
              e.preventDefault();
              setEmailTouched(true);
              setSubmitAttempted(true);
              emailInputRef.current?.focus();
            }
          }}
          className="space-y-4"
        >
          <input type="hidden" name="next" value={nextPath} />

          <h1 className="text-[22px] font-bold tracking-tight text-[var(--td-ink)]">
            เข้าสู่ระบบด้วยอีเมล
          </h1>

          {loginState?.error && !loginState?.fieldErrors?.email && (
            <div
              role="alert"
              className="rounded-xl border border-[#f5c2c0] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-error-text)]"
            >
              {loginState.error}
            </div>
          )}

          <div className="block text-sm font-medium text-[var(--td-ink)]">
            <label htmlFor="login-email" className="mb-1.5 block">
              อีเมลที่ใช้สมัคร
            </label>
            <input
              ref={emailInputRef}
              id="login-email"
              type="email"
              name="email"
              required
              autoComplete="username"
              autoFocus
              value={emailValue}
              onChange={(e) => setEmailValue(e.target.value)}
              onBlur={() => setEmailTouched(true)}
              aria-invalid={Boolean(loginEmailError)}
              aria-describedby={loginEmailError ? 'login-email-error' : undefined}
              placeholder="name@example.com"
              className={`h-11 w-full rounded-xl border bg-[var(--td-surface)] px-3.5 text-base sm:text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)] ${
                loginEmailError ? 'border-[var(--tb-danger)]' : 'border-[var(--td-field)]'
              }`}
            />
            <FieldError
              id="login-email-error"
              message={loginEmailError}
              hint="ตัวอย่าง: name@example.com"
            />
          </div>

          <div className="block text-sm font-medium text-[var(--td-ink)]">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="login-password">รหัสผ่าน</label>
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-[var(--td-emerald-ink)] underline underline-offset-4 hover:text-[var(--td-emerald)]"
              >
                ลืมรหัสผ่าน?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              name="password"
              required
              autoComplete="current-password"
              value={passwordValue}
              onChange={(e) => setPasswordValue(e.target.value)}
              placeholder="กรอกรหัสผ่าน"
              className="h-11 w-full rounded-xl border border-[var(--td-field)] bg-[var(--td-surface)] px-3.5 text-base sm:text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)]"
            />
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={pending || unavailable}
              className={`flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold text-white transition ${
                !pending && !unavailable
                  ? 'bg-[var(--td-emerald)] hover:bg-[var(--td-emerald-hover)]'
                  : 'cursor-not-allowed bg-[var(--td-muted)]'
              }`}
            >
              {isLoginPending ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
            </button>
          </div>
        </form>
      ) : (
        <form
          action={registerFormAction}
          noValidate
          onSubmit={(e) => {
            if (!nameValid || !emailValid) {
              e.preventDefault();
              setNameTouched(true);
              setEmailTouched(true);
              setSubmitAttempted(true);
              if (!nameValid) nameInputRef.current?.focus();
              else emailInputRef.current?.focus();
            }
          }}
          className="space-y-3.5"
        >
          <input type="hidden" name="next" value={nextPath} />
          <h1 className="text-[22px] font-bold tracking-tight text-[var(--td-ink)]">
            สร้างบัญชีใหม่
          </h1>

          {registerState?.error &&
            !registerState?.fieldErrors?.email &&
            !registerState?.fieldErrors?.displayName && (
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
              className="rounded-xl border border-[var(--td-tint-line)] bg-[var(--status-success-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-success-text)]"
            >
              {registerState.success}
            </div>
          )}

          <div className="block text-sm font-medium text-[var(--td-ink)]">
            <label htmlFor="register-name" className="mb-1.5 block">
              ชื่อที่แสดง
            </label>
            <input
              ref={nameInputRef}
              id="register-name"
              type="text"
              name="displayName"
              required
              minLength={2}
              autoComplete="nickname"
              maxLength={100}
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              onBlur={() => setNameTouched(true)}
              aria-invalid={Boolean(registerNameError)}
              aria-describedby={registerNameError ? 'register-name-error' : undefined}
              placeholder="กรอกชื่อที่แสดงหรือชื่อแฝง"
              className={`h-11 w-full rounded-xl border bg-[var(--td-surface)] px-3.5 text-base sm:text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)] ${
                registerNameError ? 'border-[var(--tb-danger)]' : 'border-[var(--td-field)]'
              }`}
            />
            <FieldError id="register-name-error" message={registerNameError} />
          </div>

          <div className="block text-sm font-medium text-[var(--td-ink)]">
            <label htmlFor="register-email" className="mb-1.5 block">
              อีเมล
            </label>
            <input
              ref={emailInputRef}
              id="register-email"
              type="email"
              name="email"
              required
              autoComplete="email"
              value={emailValue}
              onChange={(e) => setEmailValue(e.target.value)}
              onBlur={() => setEmailTouched(true)}
              aria-invalid={Boolean(registerEmailError)}
              aria-describedby={registerEmailError ? 'register-email-error' : undefined}
              placeholder="name@example.com"
              className={`h-11 w-full rounded-xl border bg-[var(--td-surface)] px-3.5 text-base sm:text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)] ${
                registerEmailError ? 'border-[var(--tb-danger)]' : 'border-[var(--td-field)]'
              }`}
            />
            <FieldError
              id="register-email-error"
              message={registerEmailError}
              hint="ตัวอย่าง: name@example.com"
            />
          </div>

          <div className="block text-sm font-medium text-[var(--td-ink)]">
            <label htmlFor="register-password" className="mb-1.5 block">
              รหัสผ่าน
            </label>
            <div className="relative">
              <input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                name="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={passwordValue}
                onChange={(e) => setPasswordValue(e.target.value)}
                placeholder="กรอกรหัสผ่าน"
                aria-describedby="register-password-rules"
                className="td-no-native-reveal h-11 w-full rounded-xl border border-[var(--td-field)] bg-[var(--td-surface)] pl-3.5 pr-12 text-base sm:text-sm text-[var(--td-ink)] focus:border-[var(--td-emerald)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                style={{ minHeight: 44, paddingBlock: 0 }}
                className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--td-muted)] transition hover:bg-[var(--td-canvas)] hover:text-[var(--td-ink)]"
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
              id="register-password-rules"
              aria-live="polite"
              className="mt-2 space-y-1.5 rounded-xl border border-[var(--td-line)] bg-[var(--td-canvas)] px-3 py-2.5 text-xs font-normal"
            >
              {passwordChecks.map((rule) => (
                <li
                  key={rule.id}
                  className={`flex items-center gap-2 transition-colors ${
                    rule.met
                      ? 'font-medium text-[var(--td-emerald-ink)]'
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

          <AccountChecks
            acceptTerms={acceptTerms}
            acknowledgePrivacy={acknowledgePrivacy}
            onAcceptTermsChange={setAcceptTerms}
            onAcknowledgePrivacyChange={setAcknowledgePrivacy}
          />

          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={pending || unavailable || !nameValid || !emailValid || !passwordReady || !consentReady}
              className={`flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold transition-colors ${
                !pending && !unavailable && nameValid && emailValid && passwordReady && consentReady
                  ? 'bg-[var(--td-emerald)] text-white hover:bg-[var(--td-emerald-hover)]'
                  : 'cursor-not-allowed bg-[var(--td-surface-alt)] text-[var(--td-muted)]'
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

function AccountChecks({
  acceptTerms,
  acknowledgePrivacy,
  onAcceptTermsChange,
  onAcknowledgePrivacyChange,
}: {
  acceptTerms: boolean;
  acknowledgePrivacy: boolean;
  onAcceptTermsChange: (checked: boolean) => void;
  onAcknowledgePrivacyChange: (checked: boolean) => void;
}) {
  const items = [
    {
      name: 'acceptTerms',
      label: 'ฉันยืนยันว่ามีอายุ 20 ปีบริบูรณ์ขึ้นไป และยอมรับข้อกำหนดการใช้บริการและหลักจริยธรรมการวิจัย',
      links: [
        { href: '/terms', action: 'อ่านข้อกำหนด' },
        { href: '/ethics', action: 'อ่านจริยธรรมการวิจัย' },
      ],
      checked: acceptTerms,
      onChange: onAcceptTermsChange,
    },
    {
      name: 'acknowledgePrivacy',
      label: 'ฉันรับทราบประกาศความเป็นส่วนตัว',
      links: [{ href: '/privacy', action: 'อ่านประกาศ' }],
      checked: acknowledgePrivacy,
      onChange: onAcknowledgePrivacyChange,
    },
  ];
  return (
    <fieldset className="space-y-2 text-sm text-[var(--td-ink)]">
      <legend className="font-semibold">โปรดอ่านและเลือกทั้งสองข้อเพื่อดำเนินการต่อ</legend>
      <p className="text-xs leading-relaxed text-[var(--td-muted)]">
        ผู้ใช้งานต้องมีอายุอย่างน้อย 20 ปีบริบูรณ์ตามข้อกำหนดการใช้บริการ
      </p>
      {items.map(({ name, label, links, checked, onChange }) => (
        <div key={name}>
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              name={name}
              required
              checked={checked}
              onChange={(e) => onChange(e.target.checked)}
              className="size-5 shrink-0 accent-[var(--td-emerald)]"
            />
            {label}
          </label>
          <div className="ml-8 flex flex-wrap gap-x-4">
            {links.map(({ href, action }) => (
              <Link
                key={href}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center font-medium text-[var(--td-emerald-ink)] underline"
              >
                {action} (เปิดแท็บใหม่)
              </Link>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  );
}
