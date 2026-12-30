import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { respondentSteps } from '@/components/selling-replica/data/tobdeeLanding';
import { sanitizeNextPath, validateEmailInput } from '@/features/auth/schemas';

const signOutMock = vi.fn();
const getUserMock = vi.fn();

vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock('@/lib/env', () => ({
  isSupabaseConfigured: () => true,
  runtimePolicy: () => ({ accountWrites: true, appEnv: 'test', issues: [] }),
}));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: getUserMock,
      signOut: signOutMock,
      signUp: vi.fn(),
      signInWithPassword: vi.fn(),
    },
  }),
}));

vi.mock('@/lib/audit', () => ({
  recordAuditEvent: vi.fn().mockResolvedValue(undefined),
}));

import { loginAction, logoutAction, registerAction } from '@/features/auth/actions';

describe('Prompt 2/9 — Landing, Auth Email Validation, Edge Reveal & Logout Feedback', () => {
  it('aligns landing copy with supported login methods (Email, Google, Facebook)', () => {
    const accountStep = respondentSteps.find((s) => s.key === 'account');
    expect(accountStep?.body).toContain('อีเมล');
    expect(accountStep?.body).toContain('Google');
    expect(accountStep?.body).toContain('Facebook');
  });

  it('validates email consistently with clear Thai messages', () => {
    expect(validateEmailInput('')).toBe('กรุณากรอกอีเมล');
    expect(validateEmailInput('   ')).toBe('กรุณากรอกอีเมล');
    expect(validateEmailInput('test')).toBe('รูปแบบอีเมลไม่ถูกต้อง');
    expect(validateEmailInput('abc')).toBe('รูปแบบอีเมลไม่ถูกต้อง');
    expect(validateEmailInput('user@')).toBe('รูปแบบอีเมลไม่ถูกต้อง');
    expect(validateEmailInput('user@example.com')).toBeNull();
    expect(validateEmailInput('  user@example.com  ')).toBeNull();
  });

  it('rejects invalid email server-side in registerAction and loginAction with fieldErrors', async () => {
    const regForm = new FormData();
    regForm.set('displayName', 'ผู้ทดสอบ');
    regForm.set('email', 'test');
    regForm.set('password', 'ValidPass123');
    regForm.set('acceptTerms', 'on');
    regForm.set('acknowledgePrivacy', 'on');

    const regResult = await registerAction(undefined, regForm);
    expect(regResult.error).toBe('รูปแบบอีเมลไม่ถูกต้อง');
    expect(regResult.fieldErrors?.email).toBe('รูปแบบอีเมลไม่ถูกต้อง');

    const loginForm = new FormData();
    loginForm.set('email', 'abc');
    loginForm.set('password', 'ValidPass123');
    loginForm.set('next', '/surveys');

    const loginResult = await loginAction(undefined, loginForm);
    expect(loginResult.error).toBe('รูปแบบอีเมลไม่ถูกต้อง');
    expect(loginResult.fieldErrors?.email).toBe('รูปแบบอีเมลไม่ถูกต้อง');
  });

  it('returns an actionable error from logoutAction when signOut fails instead of hanging', async () => {
    getUserMock.mockResolvedValueOnce({ data: { user: { id: 'u-1' } } });
    signOutMock.mockResolvedValueOnce({ error: { message: 'network_error' } });

    const res = await logoutAction({});
    expect(res.error).toContain('ออกจากระบบไม่สำเร็จ');
  });

  it('prevents duplicate Edge password reveal eye and preserves custom accessible toggle', () => {
    const globalsCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/globals.css'),
      'utf8',
    );
    const loginFormSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/auth/LoginForm.tsx'),
      'utf8',
    );

    expect(globalsCss).toContain('input.td-no-native-reveal::-ms-reveal');
    expect(loginFormSrc).toContain('td-no-native-reveal');
    expect(loginFormSrc).toContain("aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}");
    expect(loginFormSrc).toContain('อายุอย่างน้อย 20 ปี');
    expect(loginFormSrc).toContain('/ethics');
  });

  it('sanitizes next redirect paths to prevent open redirects while keeping valid routes', () => {
    expect(sanitizeNextPath('/surveys')).toBe('/surveys');
    expect(sanitizeNextPath('/my-surveys/create')).toBe('/my-surveys/create');
    expect(sanitizeNextPath('https://evil.example')).toBe('/dashboard');
    expect(sanitizeNextPath('//evil.example/phish')).toBe('/dashboard');
  });
});
