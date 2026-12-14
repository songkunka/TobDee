import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { StatusBadge } from '@/components/profile-ui/StatusBadge';
import { getProviderSummary } from '@/features/identity/adapter';

export const dynamic = 'force-dynamic';

export default async function ResearcherBillingPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/researcher/billing');

  const { data: projects } = await supabase
    .from('research_projects')
    .select('id, title, status, project_wallets(available_satang, reserved_satang, currency)')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: false });

  const providers = getProviderSummary();
  const rows = (projects ?? []) as unknown as {
    id: string;
    title: string;
    status: string;
    project_wallets:
      | { available_satang: number; reserved_satang: number; currency: string }
      | { available_satang: number; reserved_satang: number; currency: string }[]
      | null;
  }[];

  const totalAvailable = rows.reduce((sum, item) => {
    const wallet = Array.isArray(item.project_wallets)
      ? item.project_wallets[0]
      : item.project_wallets;
    return sum + Number(wallet?.available_satang ?? 0);
  }, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">การเงินโครงการ (Sandbox)</h1>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            กระเป๋าเงินแยกตามโครงการวิจัยสำหรับสำรองจ่าย Reward ผู้ตอบแบบสอบถาม
          </p>
        </div>
        <StatusBadge label={`Payment: ${providers.payment}`} tone="warning" />
      </div>

      <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
        <p className="text-xs text-[var(--tb-text-secondary)]">ยอดงบประมาณโครงการคงเหลือรวม</p>
        <p className="mt-2 text-3xl font-bold">{(totalAvailable / 100).toFixed(2)} ฿</p>
        <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
          ระบบยังปิดการชำระเงินจริงจนกว่าจะเชื่อมต่อ Payment Provider และผ่าน Publish Gate
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">กระเป๋าเงินรายโครงการ ({rows.length})</h2>
        {rows.length === 0 ? (
          <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6 text-center text-xs text-[var(--tb-text-secondary)]">
            ยังไม่มีกระเป๋าเงินโครงการ
          </div>
        ) : (
          <div className="divide-y divide-[var(--tb-border)] rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)]">
            {rows.map((item) => {
              const wallet = Array.isArray(item.project_wallets)
                ? item.project_wallets[0]
                : item.project_wallets;
              const avail = (Number(wallet?.available_satang ?? 0) / 100).toFixed(2);
              const reserved = (Number(wallet?.reserved_satang ?? 0) / 100).toFixed(2);
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-medium">{item.title}</p>
                    <p className="text-xs text-[var(--tb-text-secondary)]">
                      สถานะ: {item.status}
                    </p>
                  </div>
                  <p className="text-xs font-medium">
                    พร้อมใช้ {avail} ฿ · สำรองโควตา {reserved} ฿
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
