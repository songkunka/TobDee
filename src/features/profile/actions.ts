'use server';

import { revalidatePath } from 'next/cache';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured, runtimePolicy } from '@/lib/env';
import { recordAuditEvent } from '@/lib/audit';
import { respondentProfileSchema } from '@/features/profile/schemas';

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

  if (!runtimePolicy().accountWrites) return { error: 'ระบบปิดการแก้ไขโปรไฟล์ในสภาพแวดล้อมนี้' };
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
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง' };
  }

  const now = new Date().toISOString();

  const { error: userError } = await supabase
    .from('users')
    .update({
      display_name: parsed.data.displayName,
      updated_at: now,
    })
    .eq('id', user.id);

  if (userError) {
    return { error: 'ไม่สามารถอัปเดตชื่อที่แสดงได้ กรุณาลองใหม่อีกครั้ง' };
  }

  const { error: profileError } = await supabase.from('respondent_profiles').upsert(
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

  // Persist explicit attribute provenance (self_reported / unverified)
  await supabase.from('profile_attributes').upsert(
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
