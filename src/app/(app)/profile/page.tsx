import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getAuthenticatedContext } from '@/features/auth/service';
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

export default async function UnifiedProfilePage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=/profile');

  const supabase = await createSupabaseServerClient();

  const [{ data: userRow }, { data: rp }, { data: identity }] = await Promise.all([
    supabase.from('users').select('display_name').eq('id', ctx.userId).maybeSingle(),
    supabase
      .from('respondent_profiles')
      .select(
        'display_alias, birth_year, age_confirmed_18_plus, gender, region, province, education_level, occupations, income_range, interests, is_18_plus_declared',
      )
      .eq('user_id', ctx.userId)
      .maybeSingle(),
    supabase
      .from('identity_verifications')
      .select('status, provider, verified_at')
      .eq('user_id', ctx.userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const completion = calculateRespondentCompletion(rp ?? {});
  const alias = rp?.display_alias?.trim() || userRow?.display_name?.trim() || 'ผู้ใช้งาน TobDee';
  const isKycVerified = identity?.status === 'verified';

  const rows = [
    { label: 'ชื่อแสดงผล / นามแฝง', value: alias },
    { label: 'อีเมลบัญชี', value: ctx.email ?? '-' },
    {
      label: 'ยืนยันตัวตน & เกณฑ์อายุ 18+',
      value: isKycVerified
        ? `ยืนยันตัวตนแล้ว (KYC · ล็อกปีเกิด ค.ศ. ${rp?.birth_year ?? '-'})`
        : 'ยังไม่ยืนยันตัวตน (ต้องยืนยัน KYC ก่อนตอบแบบสอบถามรับเงิน)',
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
          <h1 className="text-xl font-bold">โปรไฟล์บัญชีของฉัน</h1>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            ข้อมูลบัญชีเดียวสำหรับทั้งการตอบแบบสอบถามและการสร้างแบบสอบถาม
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge
            label={`ครบ ${completion.percent}%`}
            tone={completion.percent === 100 ? 'success' : 'neutral'}
          />
          <Link
            href="/onboarding"
            className="rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--tb-surface-subtle)]"
          >
            แก้ไขโปรไฟล์
          </Link>
        </div>
      </div>

      {/* Quick links (especially helpful on Mobile More tab) */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Link
          href="/my-surveys"
          className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-4 transition hover:border-[var(--tb-text-secondary)]"
        >
          <p className="text-sm font-semibold">แบบสอบถามของฉัน</p>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            จัดการโครงการและดูผลวิเคราะห์
          </p>
        </Link>
        <Link
          href="/kyc"
          className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-4 transition hover:border-[var(--tb-text-secondary)]"
        >
          <p className="text-sm font-semibold">ยืนยันตัวตน (KYC)</p>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            {isKycVerified ? 'ยืนยันตัวตนเรียบร้อยแล้ว' : 'ยืนยันตัวตน 18+ เพื่อรับสิทธิ์เต็มรูปแบบ'}
          </p>
        </Link>
        <Link
          href="/privacy-settings"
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
