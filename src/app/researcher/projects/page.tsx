import { LoadError, Empty } from '@/components/profile-ui/WorkspaceUI';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/profile-ui/StatusBadge';
import { RESEARCH_CATEGORY_OPTIONS } from '@/modules/profiles/options';

export const dynamic = 'force-dynamic';

const statusLabels: Record<string, string> = {
  DRAFT: 'ฉบับร่าง', AI_SCREENING: 'กำลังคัดกรอง', NEEDS_ETHICS_REVIEW: 'รอตรวจจริยธรรม',
  WAITING_FOR_DOCUMENTS: 'รอเอกสาร', DOCUMENT_REVIEW: 'กำลังตรวจเอกสาร',
  ADMIN_REVIEW: 'รอผู้ดูแลตรวจ', NEEDS_REVISION: 'ต้องแก้ไข', FUNDING_REQUIRED: 'รอจัดสรรงบ',
  READY_TO_PUBLISH: 'พร้อมเผยแพร่', PUBLISHED: 'เผยแพร่แล้ว', PAUSED: 'พักชั่วคราว', CLOSED: 'ปิดแล้ว',
};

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

  const { data: projects, error } = await supabase
    .from('research_projects')
    .select('id, title, description, category, status, risk_level, created_at')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: false });

  const list = projects ?? [];

  return (
    <div className="space-y-6">
      <h1>แบบสอบถามของฉัน</h1>
      {error ? <LoadError label="โครงการ" /> : list.length === 0 ? (
        <Empty icon="projects" title="ยังไม่มีโครงการ">
          เมื่อมีโครงการ คุณจะเห็นชื่อและสถานะของแต่ละโครงการที่นี่
        </Empty>
      ) : (
        <div className="divide-y divide-[var(--tb-border)] rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)]">
          {list.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
            >
              <div>
                <p className="text-sm font-semibold">{p.title}</p>
                <p className="mt-0.5 text-sm text-[var(--tb-text-secondary)]">
                  {categoryLabel(p.category)} · ระดับความเสี่ยง {p.risk_level}
                </p>
              </div>
              <StatusBadge label={statusLabels[p.status] ?? p.status} tone="neutral" />
            </div>
          ))}
        </div>
      )}
      <section id="create" className="td-panel space-y-3 scroll-mt-6" tabIndex={-1}>
        <h2>สร้างแบบสอบถาม</h2>
        <p>ยังสร้างแบบสอบถามบนเว็บไม่ได้ ระหว่างนี้คุณเตรียมหัวข้อ กลุ่มคนที่อยากถาม และคำถามที่ต้องการใช้ไว้ก่อนได้</p>
        <p className="td-muted">ก่อนเผยแพร่ ทุกโครงการต้องผ่านการตรวจของผู้ดูแลและเงื่อนไขด้านจริยธรรมที่เกี่ยวข้อง</p>
      </section>
    </div>
  );
}
