import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { LoadError } from '@/components/profile-ui/WorkspaceUI';
import {
  RESEARCH_CATEGORY_OPTIONS,
  RESEARCHER_TYPE_OPTIONS,
} from '@/modules/profiles/options';

export const dynamic = 'force-dynamic';

function labelOf(
  options: readonly { value: string; label: string }[],
  value: string | null | undefined,
) {
  if (!value) return 'ยังไม่ระบุ';
  return options.find((item) => item.value === value)?.label ?? value;
}

export default async function ResearcherProfilePage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/researcher/profile');

  const { data: rp, error } = await supabase
      .from('researcher_profiles')
      .select(
        'display_name, researcher_type, institution_name, institution_verification_status, research_categories, bio',
      )
      .eq('user_id', user.id)
      .maybeSingle();
  if (error) return <LoadError label="ข้อมูลโปรไฟล์" />;

  const displayName = rp?.display_name?.trim() || 'ยังไม่ระบุ';
  const isVerified = rp?.institution_verification_status === 'verified';

  const rows = [
    { label: 'ชื่อที่แสดงหรือชื่อทีม', value: displayName },
    { label: 'ประเภทผู้เก็บข้อมูล', value: labelOf(RESEARCHER_TYPE_OPTIONS, rp?.researcher_type) },
    {
      label: 'สถาบัน / องค์กร',
      value: rp?.institution_name?.trim() || 'ยังไม่ระบุ',
    },
    {
      label: 'หมวดที่สนใจ',
      value:
        rp?.research_categories && rp.research_categories.length > 0
          ? rp.research_categories
              .map((cat: string) => labelOf(RESEARCH_CATEGORY_OPTIONS, cat))
              .join(', ')
          : 'ยังไม่ระบุ',
    },
    {
      label: 'แนะนำตัวหรืองานที่ทำ',
      value: rp?.bio?.trim() || 'ยังไม่ระบุ',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="td-row">
        <h1>โปรไฟล์ผู้เก็บข้อมูล</h1>
        <Link className="td-primary" href="/onboarding/researcher">
          {rp ? 'แก้ไขโปรไฟล์' : 'ตั้งค่าโปรไฟล์'}
        </Link>
      </div>
      <p className="td-muted">{isVerified ? 'ยืนยันสังกัดแล้ว' : 'ยังไม่ได้ยืนยันสังกัด'} · สถานะนี้ไม่ใช่การรับรองจริยธรรมโครงการ</p>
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
