'use server';

import { revalidatePath } from 'next/cache';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { isSupabaseConfigured, runtimePolicy } from '@/lib/env';
import { recordAuditEvent } from '@/lib/audit';
import { respondentProfileSchema } from '@/features/profile/schemas';
import { evaluateMatchingProfileCooldown } from '@/modules/profiles/completion';

export interface ProfileActionState {
  error?: string;
  success?: string;
}

export async function updateRespondentProfileAction(
  _prevState: ProfileActionState | undefined,
  formData: FormData
): Promise<ProfileActionState> {
  if (!isSupabaseConfigured()) {
    return { error: 'ยังไม่ได้ตั้งค่าการเชื่อมต่อฐานข้อมูล Supabase' };
  }

  const policy = runtimePolicy();
  if (!policy.accountWrites) {
    console.warn('[profile.update] blocked by runtimePolicy', {
      appEnv: policy.appEnv,
      issues: policy.issues,
    });
    return { error: 'ระบบบันทึกโปรไฟล์ยังไม่พร้อมใช้งานชั่วคราว กรุณาลองใหม่อีกครั้งภายหลัง' };
  }
  const parsed = respondentProfileSchema.safeParse({
    displayName: formData.get('displayName'),
    ageBand: formData.get('ageBand'),
    gender: formData.get('gender'),
    province: formData.get('province'),
    occupation: formData.get('occupation'),
    education: formData.get('education') || 'ไม่ระบุ',
    incomeBand: formData.get('incomeBand') || 'ไม่ระบุ',
    is18PlusDeclared: formData.get('is18PlusDeclared') === 'on',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'ข้อมูลโปรไฟล์ไม่ถูกต้อง' };
  }

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return { error: 'ระบบยังไม่พร้อมใช้งาน กรุณาลองใหม่อีกครั้ง' };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง' };
  }

  // Enforce the same 24-hour anti-farming cooldown as PATCH /api/v1/profile
  const appMeta =
    user.app_metadata && typeof user.app_metadata === 'object'
      ? (user.app_metadata as Record<string, unknown>)
      : {};
  const userMeta =
    user.user_metadata && typeof user.user_metadata === 'object'
      ? (user.user_metadata as Record<string, unknown>)
      : {};

  const lastUpdatedCandidate =
    (typeof appMeta.matching_profile_updated_at === 'string'
      ? appMeta.matching_profile_updated_at
      : null) ??
    (typeof userMeta.matching_profile_updated_at === 'string'
      ? userMeta.matching_profile_updated_at
      : null);

  const cooldown = evaluateMatchingProfileCooldown(lastUpdatedCandidate);
  if (cooldown.locked) {
    return {
      error: `สามารถเปลี่ยนข้อมูลจับคู่แบบสอบถามได้วันละ 1 ครั้ง (แก้ไขได้อีกครั้งในอีก ${cooldown.remainingLabel})`,
    };
  }

  const now = new Date().toISOString();

  // Stamp server-controlled app_metadata cooldown first
  const { error: metaError } = await adminClient.auth.admin.updateUserById(user.id, {
    app_metadata: {
      ...appMeta,
      matching_profile_updated_at: now,
    },
  });
  if (metaError) {
    return { error: 'ไม่สามารถบันทึกข้อมูลโปรไฟล์ได้ กรุณาลองใหม่อีกครั้ง' };
  }

  const { error: userError } = await adminClient
    .from('users')
    .update({
      display_name: parsed.data.displayName,
      updated_at: now,
    })
    .eq('id', user.id);

  if (userError) {
    return { error: 'ไม่สามารถอัปเดตชื่อที่แสดงได้ กรุณาลองใหม่อีกครั้ง' };
  }

  const { error: profileError } = await adminClient.from('respondent_profiles').upsert(
    {
      user_id: user.id,
      age_band: parsed.data.ageBand,
      gender: parsed.data.gender,
      province: parsed.data.province,
      occupation: parsed.data.occupation,
      education: parsed.data.education,
      income_band: parsed.data.incomeBand,
      is_18_plus_declared: parsed.data.is18PlusDeclared,
      updated_at: now,
    },
    { onConflict: 'user_id' }
  );

  if (profileError) {
    return { error: 'ไม่สามารถบันทึกข้อมูลโปรไฟล์ได้ กรุณาลองใหม่อีกครั้ง' };
  }

  // Best-effort sync of server-side cooldown column when P0 migration is applied
  await adminClient
    .from('respondent_profiles')
    .update({ matching_profile_updated_at: now })
    .eq('user_id', user.id)
    .then(() => null, () => null);

  // Persist explicit attribute provenance (self_reported / unverified)
  await adminClient.from('profile_attributes').upsert(
    [
      {
        user_id: user.id,
        attribute_key: 'age_band',
        value_json: parsed.data.ageBand,
        source: 'self_reported',
        verification_status: 'unverified',
        updated_at: now,
      },
      {
        user_id: user.id,
        attribute_key: 'province',
        value_json: parsed.data.province,
        source: 'self_reported',
        verification_status: 'unverified',
        updated_at: now,
      },
    ],
    { onConflict: 'user_id,attribute_key' }
  );

  await recordAuditEvent({
    actorId: user.id,
    action: 'profile.respondent.update',
    resourceType: 'respondent_profiles',
    resourceId: user.id,
    outcome: 'success',
    metadata: {
      is_18_plus_declared: parsed.data.is18PlusDeclared,
    },
  });

  revalidatePath('/respondent');
  revalidatePath('/respondent/profile');

  return { success: 'บันทึกโปรไฟล์ลงฐานข้อมูลเรียบร้อยแล้ว' };
}
