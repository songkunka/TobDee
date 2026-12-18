import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getAuthenticatedContext } from '@/features/auth/service';
import { StatusBadge } from '@/components/profile-ui/StatusBadge';
import { RESEARCH_CATEGORY_OPTIONS } from '@/modules/profiles/options';

export const dynamic = 'force-dynamic';

function categoryLabel(category: string) {
  return (
    RESEARCH_CATEGORY_OPTIONS.find((item) => item.value === category)?.label ??
    category
  );
}

export default async function MySurveysPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=/my-surveys');

  const supabase = await createSupabaseServerClient();

  const { data: projects } = await supabase
    .from('research_projects')
    .select('id, title, description, category, researcher_type, institution_name, status, risk_level, created_at')
    .eq('owner_id', ctx.userId)
    .order('created_at', { ascending: false });

  const list = projects ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold">แบบสอบถามของฉัน</h1>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            สร้างและจัดการโครงการวิจัย แบบสอบถาม กลุ่มเป้าหมาย AI Checker และติดตามผลเก็บข้อมูลได้จากบัญชีเดียว
          </p>
        </div>
        <Link
          href="/my-surveys/create"
          className="rounded-xl bg-[var(--tb-brand-accent)] px-4 py-2 text-center text-xs font-semibold text-white hover:opacity-90"
        >
          + สร้างแบบสอบถามใหม่
        </Link>
      </div>

      {list.length === 0 ? (
        <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-8 text-center">
          <p className="text-sm font-medium">คุณยังไม่ได้สร้างแบบสอบถามในบัญชีนี้</p>
          <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
            ใช้บัญชี TobDee เดิมของคุณสร้างแบบสอบถาม กำหนดกลุ่มเป้าหมาย และตรวจสอบคุณภาพด้วย AI ได้ทันที
          </p>
          <Link
            href="/my-surveys/create"
            className="mt-4 inline-block rounded-xl bg-[var(--tb-brand-accent)] px-4 py-2 text-xs font-semibold text-white"
          >
            + สร้างแบบสอบถามแรกของคุณ
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-[var(--tb-border)] rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)]">
          {list.map((p) => (
            <Link
              key={p.id}
              href={`/my-surveys/${p.id}`}
              className="flex flex-col justify-between gap-3 px-5 py-4 transition hover:bg-[var(--tb-surface-subtle)] sm:flex-row sm:items-center"
            >
              <div>
                <p className="text-sm font-semibold">{p.title}</p>
                <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
                  หมวด: {categoryLabel(p.category)}
                  {p.institution_name ? ` · ${p.institution_name}` : ''}
                  {` · Risk: ${p.risk_level}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge label={p.status} tone="neutral" />
                <span className="text-xs text-[var(--tb-brand-accent)]">จัดการ →</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
