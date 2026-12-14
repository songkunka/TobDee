import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/profile-ui/StatusBadge';
import { RESEARCH_CATEGORY_OPTIONS } from '@/modules/profiles/options';

export const dynamic = 'force-dynamic';

function categoryLabel(category: string) {
  return (
    RESEARCH_CATEGORY_OPTIONS.find((item) => item.value === category)?.label ??
    category
  );
}

export default async function ResearcherProjectsPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/researcher/projects');

  const { data: projects } = await supabase
    .from('research_projects')
    .select('id, title, description, category, status, risk_level, created_at')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: false });

  const list = projects ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold">โครงการวิจัยของคุณ</h1>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            ในช่วง Closed Beta ทุกโครงการต้องผ่านเกณฑ์จริยธรรมและการตรวจโดย Admin ก่อนเผยแพร่
          </p>
        </div>
        <Link
          href="/researcher/profile"
          className="text-xs font-medium text-[var(--tb-brand-accent)] hover:underline"
        >
          ดูข้อมูลผู้วิจัย →
        </Link>
      </div>

      {list.length === 0 ? (
        <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-8 text-center">
          <p className="text-sm font-medium">ยังไม่มีโครงการวิจัยในบัญชีนี้</p>
          <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
            Survey Builder UI สำหรับสร้างโครงการและแบบสอบถามจะเปิดให้ใช้งานเต็มรูปแบบใน Phase ถัดไป (API `/api/v1/researcher/projects` พร้อมใช้งานแล้ว)
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--tb-border)] rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)]">
          {list.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
            >
              <div>
                <p className="text-sm font-semibold">{p.title}</p>
                <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
                  หมวด: {categoryLabel(p.category)} · Risk: {p.risk_level}
                </p>
              </div>
              <StatusBadge label={p.status} tone="neutral" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
