import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/profile-ui/StatusBadge';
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

  const [{ data: userRow }, { data: rp }] = await Promise.all([
    supabase.from('users').select('display_name').eq('id', user.id).maybeSingle(),
    supabase
      .from('researcher_profiles')
      .select(
        'display_name, researcher_type, institution_name, institution_verification_status, research_categories, bio',
      )
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const displayName = rp?.display_name?.trim() || userRow?.display_name?.trim() || 'ผู้วิจัย';
  const isVerified = rp?.institution_verification_status === 'verified';

  const rows = [
    { label: 'ชื่อที่แสดง / ทีมวิจัย', value: displayName },
    { label: 'ประเภทผู้วิจัย', value: labelOf(RESEARCHER_TYPE_OPTIONS, rp?.researcher_type) },
    {
      label: 'สถาบัน / องค์กร',
      value: rp?.institution_name?.trim() || 'ยังไม่ระบุ',
    },
    {
      label: 'หมวดงานวิจัยที่สนใจเก็บข้อมูล',
      value:
        rp?.research_categories && rp.research_categories.length > 0
          ? rp.research_categories
              .map((cat: string) => labelOf(RESEARCH_CATEGORY_OPTIONS, cat))
              .join(', ')
          : 'ยังไม่ระบุ',
    },
    {
      label: 'คำอธิบายงานวิจัยโดยย่อ',
      value: rp?.bio?.trim() || 'ยังไม่ระบุ',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold">โปรไฟล์ผู้วิจัย</h1>
            <StatusBadge
              label={isVerified ? 'ยืนยันสังกัดแล้ว' : 'ยังไม่ยืนยันสถาบัน (Unverified)'}
              tone={isVerified ? 'success' : 'warning'}
            />
          </div>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            การยืนยันสังกัดจะเปลี่ยนสถานะเมื่อแนบหลักฐานและผ่านการตรวจจาก Admin แล้วเท่านั้น
          </p>
        </div>

        <Link
          href="/onboarding/researcher"
          className="rounded-xl bg-[var(--tb-control-selected)] px-4 py-2 text-xs font-medium text-[var(--tb-control-selected-text)] hover:opacity-90"
        >
          แก้ไขโปรไฟล์ผู้วิจัย →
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
