import { redirect } from 'next/navigation';
import { getAuthenticatedContext, hasAnyBackOfficeRole } from '@/features/auth/service';
import { getProviderSummary } from '@/features/identity/adapter';
import { getPublicAppEnv } from '@/lib/env';
import { StatusBadge } from '@/components/ui/StatusBadge';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=/admin');
  if (!hasAnyBackOfficeRole(ctx.roles)) redirect('/choose-role');

  const providers = getProviderSummary();
  const appEnv = getPublicAppEnv();

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border-l-[5px] border-[var(--ci-orange)] bg-[var(--ci-navy)] p-6 text-white">
        <p className="text-xs font-extrabold tracking-widest text-[var(--td-on-navy)]">
          BACK OFFICE · LEAST PRIVILEGE
        </p>
        <h1 className="mt-1 text-2xl font-bold">พื้นที่ผู้ดูแลระบบและตรวจสอบ</h1>
        <p className="mt-2 text-sm text-[var(--td-on-navy)]">
          เข้าถึงได้เฉพาะบัญชีที่ได้รับสิทธิ์ admin, reviewer หรือ finance_operator เท่านั้น
        </p>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="ci-card p-6">
          <h2 className="text-base font-bold text-[var(--ci-ink)]">สิทธิ์บัญชีของคุณ</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {ctx.roles.map((role) => (
              <StatusBadge key={role} tone="blue">
                {role}
              </StatusBadge>
            ))}
          </div>
        </div>

        <div className="ci-card p-6">
          <h2 className="text-base font-bold text-[var(--ci-ink)]">สถานะระบบและ Provider Guard</h2>
          <p className="mt-2 text-xs text-[var(--ci-muted)]">
            Environment: <strong>{appEnv}</strong> · Identity: <strong>{providers.identity}</strong> · Payment:{' '}
            <strong>{providers.payment}</strong> · AI: <strong>{providers.ai}</strong>
          </p>
        </div>
      </div>

      <section className="ci-card p-6">
        <h2 className="text-lg font-bold text-[var(--ci-ink)]">คิวงานตรวจสอบจริยธรรม (Phase 3)</h2>
        <p className="mt-1 text-sm text-[var(--ci-muted)]">
          โครงสร้างสิทธิ์และ Audit Logs พร้อมใช้งานแล้ว คิวตรวจเอกสาร EC/IRB และการอนุมัติ Publish Gate จะเปิดใน Phase 3
        </p>
      </section>
    </div>
  );
}
