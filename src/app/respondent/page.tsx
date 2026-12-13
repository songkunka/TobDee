import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getIdentityProviderStatus } from '@/features/identity/adapter';
import { StatusBadge } from '@/components/ui/StatusBadge';

export const dynamic = 'force-dynamic';

export default async function RespondentDashboardPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: profile }, { data: respondentProfile }, { data: identity }] = await Promise.all([
    supabase.from('users').select('display_name').eq('id', user.id).maybeSingle(),
    supabase.from('respondent_profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('identity_verifications')
      .select('status, provider, verified_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const kycConfig = getIdentityProviderStatus();
  const isProfileComplete = Boolean(
    respondentProfile?.age_band &&
      respondentProfile?.province &&
      respondentProfile?.occupation &&
      respondentProfile?.is_18_plus_declared
  );

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border-l-[5px] border-[var(--ci-orange)] bg-[var(--ci-navy)] p-6 text-white">
        <p className="text-xs font-extrabold tracking-widest text-[#e5ebff]">
          RESPONDENT WORKSPACE
        </p>
        <h1 className="mt-1 text-2xl font-bold">
          สวัสดีคุณ {profile?.display_name ?? 'ผู้ใช้งาน'}
        </h1>
        <p className="mt-2 text-sm text-[#e5ebff]">
          ยอดค่าตอบแทนทั้งหมดคำนวณจากบัญชี Ledger จริง (ยังไม่มีธุรกรรมใน Phase 1)
        </p>
      </section>

      <div className="ci-notice">
        <div className="flex flex-wrap items-center gap-2">
          <strong>สถานะการยืนยันตัวตน:</strong>
          <StatusBadge tone={identity?.status === 'verified' ? 'success' : 'warning'}>
            {identity?.status ?? 'unverified'}
          </StatusBadge>
          <span>— {kycConfig.labelTh}</span>
        </div>
        <p className="mt-1.5 text-xs">{kycConfig.descriptionTh}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="ci-card p-5">
          <span className="text-xs text-[var(--ci-muted)]">ยอดพร้อมถอน (บาท)</span>
          <strong className="mt-1 block text-3xl text-[var(--ci-navy)]">0.00</strong>
          <small className="text-xs text-[var(--ci-muted)]">
            รอเชื่อมต่อระบบ Reward Ledger (Phase 5)
          </small>
        </div>

        <div className="ci-card p-5">
          <span className="text-xs text-[var(--ci-muted)]">ยอดรอตรวจคุณภาพ</span>
          <strong className="mt-1 block text-3xl text-[var(--ci-navy)]">0.00</strong>
          <small className="text-xs text-[var(--ci-muted)]">
            คำตอบที่ส่งแล้วจะแสดงสถานะตามจริง
          </small>
        </div>

        <div className="ci-card p-5">
          <span className="text-xs text-[var(--ci-muted)]">ความสมบูรณ์โปรไฟล์</span>
          <strong className="mt-1 block text-2xl text-[var(--ci-navy)]">
            {isProfileComplete ? 'กรอกเบื้องต้นแล้ว' : 'ยังไม่ครบถ้วน'}
          </strong>
          <Link
            href="/respondent/profile"
            className="mt-2 inline-block text-xs font-semibold text-[var(--ci-orange-accessible)] underline"
          >
            จัดการโปรไฟล์สำหรับ Matching →
          </Link>
        </div>
      </div>

      <section className="ci-card p-8 text-center">
        <h2 className="text-lg font-bold text-[var(--ci-ink)]">
          ยังไม่มีแบบสอบถามที่เปิดรับในขณะนี้
        </h2>
        <p className="mt-1.5 text-sm text-[var(--ci-muted)]">
          แบบสอบถามจริงจะปรากฏเมื่อผ่านการตรวจสอบและ Publish Gate ใน Phase 2–4
        </p>
      </section>
    </div>
  );
}
