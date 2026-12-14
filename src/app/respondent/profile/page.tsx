import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/profile-ui/StatusBadge';
import { calculateRespondentCompletion } from '@/modules/profiles/completion';
import {
  EDUCATION_OPTIONS,
  GENDER_OPTIONS,
  INCOME_RANGE_OPTIONS,
  INTEREST_OPTIONS,
  OCCUPATION_OPTIONS,
  PROVINCE_OPTIONS,
  REGION_OPTIONS,
} from '@/modules/profiles/options';

export const dynamic = 'force-dynamic';

function labelOf(
  options: readonly { value: string; label: string }[],
  value: string | null | undefined,
) {
  if (!value) return 'ยังไม่ระบุ';
  return options.find((o) => o.value === value)?.label ?? value;
}

export default async function RespondentProfilePage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/respondent/profile');

  const [{ data: userRow }, { data: rp }] = await Promise.all([
    supabase.from('users').select('display_name').eq('id', user.id).maybeSingle(),
    supabase
      .from('respondent_profiles')
      .select(
        'display_alias, birth_year, age_confirmed_18_plus, gender, region, province, education_level, occupations, income_range, interests, is_18_plus_declared',
      )
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const completion = calculateRespondentCompletion(rp ?? {});
  const alias = rp?.display_alias?.trim() || userRow?.display_name?.trim() || 'ผู้ตอบแบบสอบถาม';

  const rows = [
    { label: 'นามแฝง (แสดงแทนตัวตน)', value: alias },
    {
      label: 'เกณฑ์อายุ 18+',
      value:
        rp?.age_confirmed_18_plus || rp?.is_18_plus_declared
          ? `ยืนยันแล้ว (Self-declared${rp?.birth_year ? ` · ค.ศ. ${rp.birth_year}` : ''})`
          : 'ยังไม่ระบุ',
    },
    { label: 'เพศ', value: labelOf(GENDER_OPTIONS, rp?.gender) },
    {
      label: 'ภูมิภาค / จังหวัด',
      value: `${labelOf(REGION_OPTIONS, rp?.region)} · ${labelOf(PROVINCE_OPTIONS, rp?.province)}`,
    },
    { label: 'ระดับการศึกษา', value: labelOf(EDUCATION_OPTIONS, rp?.education_level) },
    {
      label: 'อาชีพ / สถานะ',
      value:
        rp?.occupations && rp.occupations.length > 0
          ? rp.occupations.map((o: string) => labelOf(OCCUPATION_OPTIONS, o)).join(', ')
          : 'ยังไม่ระบุ',
    },
    { label: 'ช่วงรายได้ต่อเดือน', value: labelOf(INCOME_RANGE_OPTIONS, rp?.income_range) },
    {
      label: 'ความสนใจ',
      value:
        rp?.interests && rp.interests.length > 0
          ? rp.interests.map((i: string) => labelOf(INTEREST_OPTIONS, i)).join(', ')
          : 'ยังไม่ระบุ',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold">โปรไฟล์และการจับคู่ (Self-reported)</h1>
            <StatusBadge
              label={`${completion.percent}%`}
              tone={completion.percent >= 80 ? 'success' : 'neutral'}
            />
          </div>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            ข้อมูลใช้สำหรับจับคู่กลุ่มตัวอย่างเท่านั้น ผู้วิจัยไม่เห็นชื่อจริง อีเมล หรือเบอร์โทรของคุณ
          </p>
        </div>

        <Link
          href="/onboarding/respondent"
          className="rounded-xl bg-[var(--tb-control-selected)] px-4 py-2 text-xs font-medium text-[var(--tb-control-selected-text)] hover:opacity-90"
        >
          แก้ไขข้อมูลโปรไฟล์ →
        </Link>
      </div>

      <div className="divide-y divide-[var(--tb-border)] rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)]">
        {rows.map((item) => (
          <div key={item.label} className="px-5 py-4">
            <p className="text-xs text-[var(--tb-text-secondary)]">{item.label}</p>
            <p className="mt-1 text-sm font-medium">{item.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
