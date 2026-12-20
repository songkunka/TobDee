import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { LoadError } from '@/components/profile-ui/WorkspaceUI';

export const dynamic = 'force-dynamic';

export default async function ResearcherBillingPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/researcher/billing');

  const { data: projects, error } = await supabase
    .from('research_projects')
    .select('id, title, status, project_wallets(available_satang, reserved_satang, currency)')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: false });

  if (error) return <LoadError label="งบประมาณทดลอง" />;
  const rows = (projects ?? []) as unknown as {
    id: string;
    title: string;
    status: string;
    project_wallets:
      | { available_satang: number; reserved_satang: number; currency: string }
      | { available_satang: number; reserved_satang: number; currency: string }[]
      | null;
  }[];

  const wallets = rows.flatMap(item => {
    const wallet = Array.isArray(item.project_wallets) ? item.project_wallets[0] : item.project_wallets;
    return wallet ? [wallet] : [];
  });
  const total = wallets.reduce((sum, wallet) => sum + Number(wallet.available_satang), 0);

  return (
    <div className="space-y-6">
      <h1>งบประมาณทดลอง (Sandbox)</h1>
      <p className="td-muted">ยอดทั้งหมดใช้ทดสอบระบบเท่านั้น ยังชำระหรือจ่ายรางวัลเป็นเงินจริงไม่ได้</p>
      {wallets.length > 0 && (
        <p className="td-feature">ยอดทดลองคงเหลือรวมเฉพาะโครงการที่มีงบประมาณ <strong>{(total / 100).toFixed(2)} บาท</strong></p>
      )}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">งบประมาณรายโครงการ</h2>
        {rows.length === 0 ? (
          <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6 text-center text-sm text-[var(--tb-text-secondary)]">
            ยังไม่มีโครงการให้แสดงงบประมาณ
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
                    <p className="text-sm text-[var(--tb-text-secondary)]">
                      สถานะ: {item.status}
                    </p>
                  </div>
                  <p className="text-sm font-medium">
                    {wallet ? <>คงเหลือ {avail} ฿ · สำรอง {reserved} ฿</> : 'ยังไม่มีข้อมูลงบประมาณ'}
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
