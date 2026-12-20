import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { LoadError } from '@/components/profile-ui/WorkspaceUI';
import { calculateRespondentCompletion, evaluateSelfDeclaredAgeEligibility } from '@/modules/profiles/completion';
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

  const { data: rp, error } = await supabase
      .from('respondent_profiles')
      .select(
        'display_alias, birth_year, age_confirmed_18_plus, gender, region, province, education_level, occupations, income_range, interests',
      )
      .eq('user_id', user.id)
      .maybeSingle();
  if (error) return <LoadError label="ข้อมูลโปรไฟล์" />;

  const completion = calculateRespondentCompletion(rp ?? {});
  const alias = rp?.display_alias?.trim() || 'ยังไม่ระบุ';
  const age = evaluateSelfDeclaredAgeEligibility(rp?.birth_year, !!rp?.age_confirmed_18_plus);

  const rows = [
    { label: 'นามแฝง', value: alias },
    {
      label: 'เกณฑ์อายุ 18+',
      value:
        (rp?.birth_year ? 'เกิด ค.ศ. ' + rp.birth_year + ' · ' : '') +
        (age.eligible ? 'ยืนยันอายุด้วยตัวเองแล้ว' : 'ยังไม่ผ่านเกณฑ์หรือยังไม่ได้ยืนยัน'),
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
    <div className="space-y-5">
      <div className="td-row">
        <h1>โปรไฟล์ผู้ตอบ</h1>
        <Link className="td-primary" href="/onboarding/respondent">
          {rp ? 'แก้ไขโปรไฟล์' : 'ตั้งค่าโปรไฟล์'}
        </Link>
      </div>
      <p className="td-muted">
        ข้อมูลจับคู่ที่เลือกกรอกได้ {completion.completedSteps} จาก {completion.totalSteps} ส่วน
        · เกณฑ์อายุแยกจากข้อมูลจับคู่และการยืนยันตัวตน
      </p>
      <dl className="td-panel td-divided !py-1">
        {rows.map(item => (
          <div className="grid gap-1 py-4 sm:grid-cols-[12rem_1fr] sm:gap-6" key={item.label}>
            <dt className="td-muted">{item.label}</dt>
            <dd className="font-medium whitespace-pre-line">{item.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
