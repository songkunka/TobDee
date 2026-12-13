import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getProviderSummary } from '@/features/identity/adapter';
import { StatusBadge } from '@/components/ui/StatusBadge';

export const dynamic = 'force-dynamic';

export default async function ResearcherDashboardPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('users')
    .select('display_name')
    .eq('id', user.id)
    .maybeSingle();

  const providers = getProviderSummary();

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border-l-[5px] border-[var(--ci-orange)] bg-[var(--ci-navy)] p-6 text-white">
        <p className="text-xs font-extrabold tracking-widest text-[#e5ebff]">
          RESEARCHER WORKSPACE
        </p>
        <h1 className="mt-1 text-2xl font-bold">
          พื้นที่นักวิจัย · คุณ {profile?.display_name ?? 'ผู้ใช้งาน'}
        </h1>
        <p className="mt-2 text-sm text-[#e5ebff]">
          จัดการโครงการวิจัย ตรวจคำถามด้านจริยธรรม และเข้าถึงกลุ่มตัวอย่างจริง (พร้อมใช้งาน Phase 1 Foundation)
        </p>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="ci-card p-5">
          <span className="text-xs text-[var(--ci-muted)]">โครงการวิจัยทั้งหมด</span>
          <strong className="mt-1 block text-3xl text-[var(--ci-navy)]">0</strong>
          <small className="text-xs text-[var(--ci-muted)]">
            Survey Builder จะเปิดให้สร้างใน Phase 2
          </small>
        </div>

        <div className="ci-card p-5">
          <span className="text-xs text-[var(--ci-muted)]">คำตอบที่ได้รับจริง</span>
          <strong className="mt-1 block text-3xl text-[var(--ci-navy)]">0</strong>
          <small className="text-xs text-[var(--ci-muted)]">
            นับเฉพาะคำตอบที่ผ่าน Publish Gate แล้ว
          </small>
        </div>

        <div className="ci-card p-5">
          <span className="text-xs text-[var(--ci-muted)]">สถานะ AI &amp; Payment Adapter</span>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusBadge tone="blue">AI: {providers.ai}</StatusBadge>
            <StatusBadge tone="warning">Payment: {providers.payment}</StatusBadge>
          </div>
          <small className="mt-2 block text-xs text-[var(--ci-muted)]">
            ปิดรับชำระเงินจริงจนกว่าจะเชื่อมต่อและผ่าน Publish Gate
          </small>
        </div>
      </div>

      <section className="ci-card p-6">
        <h2 className="text-lg font-bold text-[var(--ci-ink)]">แผนการเปิดใช้งานฟีเจอร์ฝั่งนักวิจัย</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-[var(--ci-line)] bg-[var(--ci-cream)] p-4">
            <StatusBadge tone="peach">Phase 2</StatusBadge>
            <h3 className="mt-2 font-bold text-[var(--ci-ink)]">Survey Builder &amp; Versioning</h3>
            <p className="mt-1 text-xs text-[var(--ci-muted)]">
              สร้าง/แก้ไข Draft คำถาม สกรีนเงื่อนไข และล็อกเวอร์ชันแบบสอบถามจริงใน DB
            </p>
          </div>
          <div className="rounded-xl border border-[var(--ci-line)] bg-[var(--ci-cream)] p-4">
            <StatusBadge tone="blue">Phase 3</StatusBadge>
            <h3 className="mt-2 font-bold text-[var(--ci-ink)]">AI Guardian &amp; Publish Gate</h3>
            <p className="mt-1 text-xs text-[var(--ci-muted)]">
              AI ตรวจคำถามชี้นำ อัปโหลดเอกสาร EC/IRB แบบ Private Storage และส่งให้ทีมตรวจอนุมัติ
            </p>
          </div>
          <div className="rounded-xl border border-[var(--ci-line)] bg-[var(--ci-cream)] p-4">
            <StatusBadge tone="success">Phase 4–5</StatusBadge>
            <h3 className="mt-2 font-bold text-[var(--ci-ink)]">Matching &amp; Safe Export</h3>
            <p className="mt-1 text-xs text-[var(--ci-muted)]">
              จองโควตาแบบ Transaction, Dashboard เรียลไทม์ และส่งออก CSV แบบ Pseudonymous ID
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
