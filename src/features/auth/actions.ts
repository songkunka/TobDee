'use server';

import { noticeVersion } from '@/lib/legal';
import { authCallbackUrl } from '@/lib/routing';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured, runtimePolicy } from '@/lib/env';
import { recordAuditEvent } from '@/lib/audit';
import { resolvePostAuthRoute } from '@/features/auth/service';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  sanitizeNextPath,
} from '@/features/auth/schemas';

export interface AuthActionState {
  error?: string;
  success?: string;
  fieldErrors?: {
    displayName?: string;
    email?: string;
    password?: string;
  };
}

function resolveSiteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.URL?.trim() ||
    'http://localhost:3000'
  );
}

export async function registerAction(
  _prevState: AuthActionState | undefined,
  formData: FormData
): Promise<AuthActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        'ระบบบัญชียังไม่พร้อมให้บริการ กรุณาลองใหม่ภายหลัง',
    };
  }

  const policy = runtimePolicy();
  if (!policy.accountWrites) {
    console.warn('[auth.register] blocked by runtimePolicy', {
      appEnv: policy.appEnv,
      issues: policy.issues,
    });
    return {
      error: 'ระบบสมัครสมาชิกยังไม่พร้อมใช้งานชั่วคราว กรุณาลองใหม่อีกครั้งภายหลัง',
    };
  }

  const parsed = registerSchema.safeParse({
    displayName: formData.get('displayName'),
    email: formData.get('email'),
    password: formData.get('password'),
    acceptTerms: formData.get('acceptTerms') === 'on',
    acknowledgePrivacy: formData.get('acknowledgePrivacy') === 'on',
  });

  if (!parsed.success) {
    const fieldErrors: NonNullable<AuthActionState['fieldErrors']> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (
        (key === 'displayName' || key === 'email' || key === 'password') &&
        !fieldErrors[key]
      ) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง',
      fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const next = sanitizeNextPath(formData.get('next'));
  const postRegisterNext = next === '/dashboard' ? '/onboarding?welcome=1' : next;
  const siteUrl = resolveSiteUrl();

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: authCallbackUrl(siteUrl, postRegisterNext),
      data: {
        display_name: parsed.data.displayName,
      },
    },
  });

  if (error || !data.user) {
    await recordAuditEvent({
      action: 'auth.register',
      resourceType: 'user',
      outcome: 'failed',
      metadata: { reason: error?.code ?? 'signup_failed' },
    });
    if (error?.code === 'over_email_send_rate_limit') {
      return {
        error:
          'ส่งอีเมลยืนยันเกินจำนวนที่กำหนดชั่วคราว กรุณารอสักครู่แล้วลองใหม่อีกครั้ง หรือตรวจสอบกล่องข้อความของอีเมลที่เพิ่งสมัครไปก่อนหน้า',
      };
    }
    return { error: 'ไม่สามารถสมัครสมาชิกได้ กรุณาตรวจสอบอีเมลหรือลองใหม่อีกครั้ง' };
  }

  const now = new Date().toISOString();
  await Promise.all([
    data.session && supabase.from('users').upsert({
      id: data.user.id,
      display_name: parsed.data.displayName,
      accepted_terms_version: noticeVersion,
      accepted_terms_at: now,
      acknowledged_privacy_version: noticeVersion,
      acknowledged_privacy_at: now,
      has_seen_creator_onboarding: false,
    }),
    data.session && supabase.from('respondent_profiles').upsert(
      {
        user_id: data.user.id,
        display_alias: parsed.data.displayName.slice(0, 60),
      },
      { onConflict: 'user_id' },
    ),
    recordAuditEvent({
      actorId: data.user.id,
      action: 'auth.register',
      resourceType: 'user',
      resourceId: data.user.id,
      outcome: 'success',
      metadata: {
        terms_version: noticeVersion,
        privacy_version: noticeVersion,
        email_confirmed: Boolean(data.session),
      },
    }),
  ]);

  if (!data.session) {
    return {
      success: 'ส่งลิงก์ยืนยันไปยังอีเมลของคุณแล้ว กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ',
    };
  }

  redirect(await resolvePostAuthRoute(data.user.id, postRegisterNext));
}

export async function loginAction(
  _prevState: AuthActionState | undefined,
  formData: FormData
): Promise<AuthActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        'ระบบบัญชียังไม่พร้อมให้บริการ กรุณาลองใหม่ภายหลัง',
    };
  }

  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
    nextPath: String(formData.get('next') ?? '/dashboard'),
  });

  if (!parsed.success) {
    const fieldErrors: NonNullable<AuthActionState['fieldErrors']> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if ((key === 'email' || key === 'password') && !fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      error: parsed.error.issues[0]?.message ?? 'กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน',
      fieldErrors,
    };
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
      .select('id, status')
      .eq('id', data.user.id)
      .maybeSingle(),
    resolvePostAuthRoute(data.user.id, safeNext),
  ]);

  if (existingUser?.status && existingUser.status !== 'active') {
    await supabase.auth.signOut().catch(() => null);
    await recordAuditEvent({
      actorId: data.user.id,
      action: 'auth.login',
      resourceType: 'session',
      resourceId: data.user.id,
      outcome: 'denied',
      metadata: { reason: `account_${existingUser.status}` },
    });
    return {
      error: 'บัญชีนี้ถูกระงับหรือปิดการใช้งานแล้ว กรุณาติดต่อทีมงานเพื่อขอความช่วยเหลือ',
    };
  }

  await recordAuditEvent({
    actorId: data.user.id,
    action: 'auth.login',
    resourceType: 'session',
    resourceId: data.user.id,
    outcome: 'success',
  });

  if (!existingUser && runtimePolicy().accountWrites) {
    await Promise.all([
      supabase.from('users').insert({
        id: data.user.id,
        display_name: displayName,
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

export async function logoutAction(
  _prevState?: AuthActionState,
): Promise<AuthActionState> {
  void _prevState;
  if (isSupabaseConfigured()) {
    try {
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
        }).catch(() => null);
      }

      const { error } = await supabase.auth.signOut();
      if (error) {
        return {
          error: 'ออกจากระบบไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง',
        };
      }
    } catch {
      return {
        error: 'ออกจากระบบไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง',
      };
    }
  }

  redirect('/login');
}

export async function requestPasswordResetAction(
  _prevState: AuthActionState | undefined,
  formData: FormData,
): Promise<AuthActionState> {
  if (!isSupabaseConfigured()) {
    return { error: 'ระบบบัญชียังไม่พร้อมให้บริการ กรุณาลองใหม่ภายหลัง' };
  }

  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get('email'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'รูปแบบอีเมลไม่ถูกต้อง' };
  }

  const supabase = await createSupabaseServerClient();
  const siteUrl = resolveSiteUrl();
  const redirectTo = authCallbackUrl(siteUrl, '/reset-password');

  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    { redirectTo },
  );

  if (error) {
    const code = error.code ?? '';
    const msg = error.message?.toLowerCase() ?? '';
    if (
      code === 'over_email_send_rate_limit' ||
      msg.includes('rate limit')
    ) {
      return {
        error: 'มีการส่งอีเมลบ่อยเกินไปในขณะนี้ กรุณารอสักครู่แล้วลองใหม่อีกครั้ง',
      };
    }
  }

  await recordAuditEvent({
    action: 'auth.password_reset_request',
    resourceType: 'session',
    outcome: error ? 'failed' : 'success',
  });

  // Uniform non-enumerating confirmation message
  return {
    success:
      'หากอีเมลนี้ลงทะเบียนไว้กับตอบดี ระบบได้ส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปยังกล่องจดหมายของคุณแล้ว (กรุณาตรวจสอบโฟลเดอร์อีเมลขยะด้วย)',
  };
}

export async function updatePasswordAction(
  _prevState: AuthActionState | undefined,
  formData: FormData,
): Promise<AuthActionState> {
  if (!isSupabaseConfigured()) {
    return { error: 'ระบบบัญชียังไม่พร้อมให้บริการ กรุณาลองใหม่ภายหลัง' };
  }

  const parsed = resetPasswordSchema.safeParse({
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'กรุณากรอกรหัสผ่านให้ครบตามเงื่อนไข',
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      error: 'ลิงก์ตั้งรหัสผ่านใหม่หมดอายุหรือไม่ถูกต้อง กรุณาขอลิงก์ใหม่อีกครั้ง',
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      error: 'ไม่สามารถเปลี่ยนรหัสผ่านได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง',
    };
  }

  await recordAuditEvent({
    actorId: user.id,
    action: 'auth.password_updated',
    resourceType: 'users',
    resourceId: user.id,
    outcome: 'success',
  });

  return {
    success: 'ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว คุณสามารถเข้าใช้งานระบบได้ทันที',
  };
}
