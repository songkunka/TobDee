import { decline, provinceLabel } from '@/modules/profiles/answers';
import { sharedPath } from '@/lib/workspace';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getAuthUser, getUserProfileRow } from '@/features/auth/service';
import { LoadError } from '@/components/profile-ui/WorkspaceUI';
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
  if (!value) return 'ยังไม่ตอบ';
  if (value === decline.value) return decline.label;
  if (options === PROVINCE_OPTIONS && value === 'other') return provinceLabel(value);
  return options.find((o) => o.value === value)?.label ?? value;
}

export default async function UnifiedProfilePage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const user = await getAuthUser();
  if (!user) redirect('/login?next=/profile');

  const supabase = await createSupabaseServerClient();

  const [{ data: userRow }, { data: rp, error: profileError }] = await Promise.all([
    getUserProfileRow(user.id),
    supabase
      .from('respondent_profiles')
      .select(
        'display_alias, birth_year, age_confirmed_18_plus, gender, region, province, education_level, occupations, income_range, interests',
      )
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  if (profileError) {
    return <LoadError label="โปรไฟล์" />;
  }

  const completion = calculateRespondentCompletion(rp ?? {});
  const alias = rp?.display_alias?.trim() || userRow?.display_name?.trim() || 'ผู้ใช้งาน TobDee';

  const rows = [
    { label: 'ชื่อแสดงผล / นามแฝง', value: alias },
    { label: 'อีเมลบัญชี', value: user.email ?? '-' },
    {
      label: 'การยืนยันตัวตน',
      value: 'e-KYC ยังไม่เปิดบริการ · อายุในโปรไฟล์เป็นข้อมูลที่แจ้งเอง',
    },
    { label: 'ปีเกิด (ค.ศ.)', value: rp?.birth_year ?? 'ยังไม่ตอบ' },
    { label: 'เพศ', value: labelOf(GENDER_OPTIONS, rp?.gender) },
    {
      label: 'ภูมิภาค / จังหวัดปัจจุบัน',
      value: `${labelOf(REGION_OPTIONS, rp?.region)} · ${labelOf(PROVINCE_OPTIONS, rp?.province)}`,
    },
    { label: 'ระดับการศึกษา', value: labelOf(EDUCATION_OPTIONS, rp?.education_level) },
    {
      label: 'อาชีพ / สถานะ',
      value:
        rp?.occupations && rp.occupations.length > 0
          ? rp.occupations.map((o: string) => labelOf(OCCUPATION_OPTIONS, o)).join(', ')
          : 'ยังไม่ตอบ',
    },
    { label: 'ช่วงรายได้ต่อเดือน', value: labelOf(INCOME_RANGE_OPTIONS, rp?.income_range) },
    {
      label: 'ความสนใจ',
      value:
        rp?.interests && rp.interests.length > 0
          ? rp.interests.map((i: string) => labelOf(INTEREST_OPTIONS, i)).join(', ')
          : 'ยังไม่ตอบ',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold">โปรไฟล์บัญชีของฉัน</h1>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            ข้อมูลบัญชีเดียวสำหรับทั้งการตอบแบบสอบถามและการสร้างแบบสอบถาม
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge
            label={`ข้อมูลเลือกตอบ ${completion.percent}%`}
            tone={completion.percent === 100 ? 'success' : 'neutral'}
          />
          <Link
            href={sharedPath("/onboarding", from)}
            prefetch={false}
            className="rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--tb-surface-subtle)]"
          >
            แก้ไขโปรไฟล์
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href={sharedPath('/kyc', from)}
          prefetch={false}
          className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-4 transition hover:border-[var(--tb-text-secondary)]"
        >
          <p className="text-sm font-semibold">สถานะยืนยันตัวตน (KYC)</p>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            ดูข้อมูลอายุและข้อจำกัดของระบบทดลอง
          </p>
        </Link>
        <Link
          href={sharedPath('/privacy-settings', from)}
          prefetch={false}
          className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-4 transition hover:border-[var(--tb-text-secondary)]"
        >
          <p className="text-sm font-semibold">ความเป็นส่วนตัว &amp; PDPA</p>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            จัดการข้อมูลส่วนบุคคลและคำขอลบข้อมูล
          </p>
        </Link>
      </div>

      <div className="divide-y divide-[var(--tb-border)] rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)]">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
            <span className="text-xs text-[var(--tb-text-secondary)]">{row.label}</span>
            <span className="text-xs font-medium">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
