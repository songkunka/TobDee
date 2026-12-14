'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { recordAuditEvent } from '@/lib/audit';
import { ACTIVE_ROLE_COOKIE } from '@/lib/routing';
import { resolvePostAuthRoute } from '@/features/auth/service';
import {
  loginSchema,
  registerSchema,
  sanitizeNextPath,
  selfServiceRoleSchema,
  type SelfServiceRole,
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
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${siteUrl}/choose-role`,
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
  const { error: upsertError } = await supabase.from('users').upsert({
    id: data.user.id,
    display_name: parsed.data.displayName,
    accepted_terms_version: 'v1.0',
    accepted_terms_at: now,
    acknowledged_privacy_version: 'v1.0',
    acknowledged_privacy_at: now,
    marketing_opt_in: parsed.data.marketingOptIn,
  });

  if (upsertError) {
    // User row creation may wait for confirmed session if email confirmation is enabled
    // and RLS requires an active session. Ensure metadata is preserved.
  }

  await recordAuditEvent({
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
  });

  if (!data.session) {
    return {
      success: 'ส่งลิงก์ยืนยันไปยังอีเมลของคุณแล้ว กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ',
    };
  }

  redirect('/choose-role');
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
    nextPath: String(formData.get('next') ?? '/choose-role'),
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

  // Ensure public.users row exists after email confirmation flow
  const displayName =
    typeof data.user.user_metadata?.display_name === 'string' &&
    data.user.user_metadata.display_name.trim().length >= 2
      ? data.user.user_metadata.display_name.trim()
      : 'ผู้ใช้งาน';

  const { data: existingUser } = await supabase
    .from('users')
    .select('id')
    .eq('id', data.user.id)
    .maybeSingle();

  if (!existingUser) {
    const now = new Date().toISOString();
    await supabase.from('users').insert({
      id: data.user.id,
      display_name: displayName,
      accepted_terms_version: 'v1.0',
      accepted_terms_at: now,
      acknowledged_privacy_version: 'v1.0',
      acknowledged_privacy_at: now,
    });
  }

  await recordAuditEvent({
    actorId: data.user.id,
    action: 'auth.login',
    resourceType: 'session',
    resourceId: data.user.id,
    outcome: 'success',
  });

  const safeNext = sanitizeNextPath(parsed.data.nextPath);
  const destination = await resolvePostAuthRoute(data.user.id, safeNext);
  redirect(destination);
}

export async function selectRoleAction(roleInput: SelfServiceRole) {
  const parsed = selfServiceRoleSchema.safeParse(roleInput);
  if (!parsed.success) {
    redirect('/choose-role');
  }

  if (!isSupabaseConfigured()) {
    redirect('/login?reason=supabase_not_configured');
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const role = parsed.data;
  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_ROLE_COOKIE, role, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
  });

  await supabase
    .from('user_roles')
    .upsert({ user_id: user.id, role }, { onConflict: 'user_id,role' });

  if (role === 'respondent') {
    const { data: rp } = await supabase
      .from('respondent_profiles')
      .select('onboarding_completed_at')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!rp) {
      await supabase
        .from('respondent_profiles')
        .upsert({ user_id: user.id }, { onConflict: 'user_id' });
    }

    await recordAuditEvent({
      actorId: user.id,
      action: 'role.select',
      resourceType: 'user_roles',
      resourceId: user.id,
      outcome: 'success',
      metadata: { role: 'respondent' },
    });

    revalidatePath('/respondent');
    redirect(rp?.onboarding_completed_at ? '/respondent/home' : '/onboarding/respondent');
  }

  const { data: resProfile } = await supabase
    .from('researcher_profiles')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();

  await recordAuditEvent({
    actorId: user.id,
    action: 'role.select',
    resourceType: 'user_roles',
    resourceId: user.id,
    outcome: 'success',
    metadata: { role: 'researcher' },
  });

  revalidatePath('/researcher');
  redirect(resProfile?.id ? '/researcher/home' : '/onboarding/researcher');
}

export async function selectRoleFormAction(formData: FormData) {
  const role = String(formData.get('role') ?? '') as SelfServiceRole;
  await selectRoleAction(role);
}

export async function logoutAction() {
  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_ROLE_COOKIE);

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
