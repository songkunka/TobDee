'use server';

import { authCallbackUrl } from '@/lib/routing';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured, runtimePolicy } from '@/lib/env';
import { recordAuditEvent } from '@/lib/audit';
import { resolvePostAuthRoute } from '@/features/auth/service';
import {
  loginSchema,
  registerSchema,
  sanitizeNextPath,
} from '@/features/auth/schemas';

export interface AuthActionState {
  error?: string;
  success?: string;
}

export async function registerAction(
  _prevState: AuthActionState | undefined,
  formData: FormData
): Promise<AuthActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        'ยังไม่ได้ตั้งค่า Supabase (NEXT_PUBLIC_SUPABASE_URL / ANON_KEY) กรุณาตั้งค่า .env.local ก่อนสมัครสมาชิกจริง',
    };
  }

  if (!runtimePolicy().accountWrites) {
    return { error: 'ยังไม่เปิดรับสมัครสมาชิกในสภาพแวดล้อมนี้ บัญชีเดิมยังเข้าสู่ระบบได้' };
  }

  const parsed = registerSchema.safeParse({
    displayName: formData.get('displayName'),
    email: formData.get('email'),
    password: formData.get('password'),
    acceptTerms: formData.get('acceptTerms') === 'on',
    acknowledgePrivacy: formData.get('acknowledgePrivacy') === 'on',
    marketingOptIn: formData.get('marketingOptIn') === 'on',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' };
  }

  const supabase = await createSupabaseServerClient();
  const next = sanitizeNextPath(formData.get('next'));
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: authCallbackUrl(siteUrl, next),
      data: { display_name: parsed.data.displayName },
    },
  });

  if (error || !data.user) {
    await recordAuditEvent({
      action: 'auth.register',
      resourceType: 'user',
      outcome: 'failed',
      metadata: { reason: error?.code ?? 'signup_failed' },
    });
    return { error: 'ไม่สามารถสมัครสมาชิกได้ กรุณาตรวจสอบอีเมลหรือลองใหม่อีกครั้ง' };
  }

  const now = new Date().toISOString();
  await Promise.all([
    supabase.from('users').upsert({
      id: data.user.id,
      display_name: parsed.data.displayName,
      accepted_terms_version: 'v1.0',
      accepted_terms_at: now,
      acknowledged_privacy_version: 'v1.0',
      acknowledged_privacy_at: now,
      marketing_opt_in: parsed.data.marketingOptIn,
      has_seen_creator_onboarding: false,
    }),
    supabase.from('respondent_profiles').upsert(
      { user_id: data.user.id },
      { onConflict: 'user_id' },
    ),
    recordAuditEvent({
      actorId: data.user.id,
      action: 'auth.register',
      resourceType: 'user',
      resourceId: data.user.id,
      outcome: 'success',
      metadata: {
        terms_version: 'v1.0',
        privacy_version: 'v1.0',
        email_confirmed: Boolean(data.session),
      },
    }),
  ]);

  if (!data.session) {
    return {
      success: 'ส่งลิงก์ยืนยันไปยังอีเมลของคุณแล้ว กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ',
    };
  }

  redirect(await resolvePostAuthRoute(data.user.id, next));
}

export async function loginAction(
  _prevState: AuthActionState | undefined,
  formData: FormData
): Promise<AuthActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        'ยังไม่ได้ตั้งค่า Supabase (NEXT_PUBLIC_SUPABASE_URL / ANON_KEY) กรุณาตั้งค่า .env.local ก่อนเข้าสู่ระบบจริง',
    };
  }

  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
    nextPath: String(formData.get('next') ?? '/dashboard'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน' };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    await recordAuditEvent({
      action: 'auth.login',
      resourceType: 'session',
      outcome: 'denied',
      metadata: { reason: error?.code ?? 'invalid_credentials' },
    });
    return { error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง หรือยังไม่ได้ยืนยันอีเมล' };
  }

  const displayName =
    typeof data.user.user_metadata?.display_name === 'string' &&
    data.user.user_metadata.display_name.trim().length >= 2
      ? data.user.user_metadata.display_name.trim()
      : 'ผู้ใช้งาน';

  const safeNext = sanitizeNextPath(parsed.data.nextPath);

  const [{ data: existingUser }, destination] = await Promise.all([
    supabase
      .from('users')
      .select('id')
      .eq('id', data.user.id)
      .maybeSingle(),
    resolvePostAuthRoute(data.user.id, safeNext),
    recordAuditEvent({
      actorId: data.user.id,
      action: 'auth.login',
      resourceType: 'session',
      resourceId: data.user.id,
      outcome: 'success',
    }),
  ]);

  if (!existingUser && runtimePolicy().accountWrites) {
    const now = new Date().toISOString();
    await Promise.all([
      supabase.from('users').insert({
        id: data.user.id,
        display_name: displayName,
        accepted_terms_version: 'v1.0',
        accepted_terms_at: now,
        acknowledged_privacy_version: 'v1.0',
        acknowledged_privacy_at: now,
        has_seen_creator_onboarding: false,
      }),
      supabase.from('respondent_profiles').upsert(
        { user_id: data.user.id },
        { onConflict: 'user_id' },
      ),
    ]);
  }

  redirect(destination);
}

export async function logoutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      await recordAuditEvent({
        actorId: user.id,
        action: 'auth.logout',
        resourceType: 'session',
        resourceId: user.id,
        outcome: 'success',
      });
    }

    await supabase.auth.signOut();
  }

  redirect('/login');
}
