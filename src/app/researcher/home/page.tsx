import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/profile-ui/StatusBadge';
import { getProviderSummary } from '@/features/identity/adapter';
import { calculateResearcherCompletion } from '@/modules/profiles/completion';
import { RESEARCHER_TYPE_OPTIONS } from '@/modules/profiles/options';

export const dynamic = 'force-dynamic';

export default async function ResearcherHomePage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/researcher/home');

  const [{ data: userRow }, { data: rp }, { data: projects }] = await Promise.all([
    supabase.from('users').select('display_name').eq('id', user.id).maybeSingle(),
    supabase
      .from('researcher_profiles')
      .select(
        'display_name, researcher_type, institution_name, institution_verification_status, research_categories, bio',
      )
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('research_projects')
      .select('id, status')
      .eq('owner_id', user.id),
  ]);

  const providers = getProviderSummary();
  const completion = calculateResearcherCompletion(rp ?? {});
  const displayName = rp?.display_name?.trim() || userRow?.display_name?.trim() || 'ผู้วิจัย';
  const typeLabel =
    RESEARCHER_TYPE_OPTIONS.find((item) => item.value === rp?.researcher_type)
      ?.label ?? 'ผู้วิจัย';
  const isVerified = rp?.institution_verification_status === 'verified';
  const projectList = projects ?? [];
  const publishedCount = projectList.filter((p) => p.status === 'PUBLISHED').length;

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--tb-surface-subtle)] text-lg font-bold">
            {displayName.slice(0, 2).toUpperCase()}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold">{displayName}</h1>
              <StatusBadge label={typeLabel} tone="neutral" />
              <StatusBadge
                label={isVerified ? 'ยืนยันสังกัดแล้ว' : 'ยังไม่ยืนยันสถาบัน (Unverified)'}
                tone={isVerified ? 'success' : 'warning'}
              />
            </div>
            <p className="text-xs text-[var(--tb-text-secondary)]">
              โปรไฟล์นี้ไม่ใช่การอนุมัติจริยธรรมการวิจัย — ทุกโครงการต้องผ่านการตรวจตามเงื่อนไขก่อนเผยแพร่
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/researcher/projects"
            className="rounded-xl bg-[var(--tb-control-selected)] px-4 py-2 text-xs font-medium text-[var(--tb-control-selected-text)] hover:opacity-90"
          >
            จัดการโครงการวิจัย →
          </Link>
          <Link
            href="/onboarding/researcher"
            className="rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-4 py-2 text-xs font-medium text-[var(--tb-text-primary)] hover:bg-[var(--tb-surface-subtle)]"
          >
            แก้ไขโปรไฟล์
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          href="/researcher/projects"
          className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5 transition hover:border-[var(--tb-text-secondary)]"
        >
          <p className="text-xs text-[var(--tb-text-secondary)]">โครงการวิจัยทั้งหมด</p>
          <p className="mt-2 text-2xl font-bold">{projectList.length}</p>
          <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
            เผยแพร่อยู่ {publishedCount} โครงการ
          </p>
        </Link>

        <Link
          href="/researcher/billing"
          className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5 transition hover:border-[var(--tb-text-secondary)]"
        >
          <p className="text-xs text-[var(--tb-text-secondary)]">สถานะระบบการเงิน</p>
          <p className="mt-2 text-lg font-bold">Payment: {providers.payment}</p>
          <p className="mt-1 text-xs text-[var(--tb-brand-accent)]">
            ดูรายละเอียดงบโครงการ →
          </p>
        </Link>

        <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
          <p className="text-xs text-[var(--tb-text-secondary)]">AI Guardian Adapter</p>
          <p className="mt-2 text-lg font-bold">AI: {providers.ai}</p>
          <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
            ช่วยคัดกรองคำถามชี้นำก่อนส่งตรวจ
          </p>
        </div>
      </div>

      {/* Researcher Profile Completion */}
      <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">ความครบถ้วนโปรไฟล์ผู้วิจัย</h2>
            <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
              กรอกแล้ว {completion.completedSteps} จาก {completion.totalSteps} ส่วน ({completion.percent}%)
            </p>
          </div>
          <Link
            href="/onboarding/researcher"
            className="text-xs font-medium text-[var(--tb-brand-accent)] hover:underline"
          >
            ตั้งค่าต่อ →
          </Link>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--tb-surface-subtle)]">
          <div
            className="h-full bg-[var(--tb-text-primary)] transition-all"
            style={{ width: `${completion.percent}%` }}
          />
        </div>
      </div>
    </div>
  );
}
