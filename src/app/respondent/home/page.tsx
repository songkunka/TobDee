import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { StatusBadge } from '@/components/profile-ui/StatusBadge';
import { getAuthenticatedContext } from '@/features/auth/service';
import { getIdentityProviderStatus } from '@/features/identity/adapter';
import { calculateRespondentCompletion } from '@/modules/profiles/completion';

export const dynamic = 'force-dynamic';

export default async function RespondentHomePage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=/respondent/home');

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();

  const [{ data: rp }, { data: identity }, openRes, accountRes] = await Promise.all([
    supabase
      .from('respondent_profiles')
      .select(
        'pseudonym_id, display_alias, onboarding_completed_at, birth_year, age_confirmed_18_plus, gender, region, province, education_level, occupations, income_range, interests, is_18_plus_declared',
      )
      .eq('user_id', ctx.userId)
      .maybeSingle(),
    supabase
      .from('identity_verifications')
      .select('status, provider, verified_at')
      .eq('user_id', ctx.userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    adminClient
      ? adminClient
          .from('research_projects')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'PUBLISHED')
      : Promise.resolve({ count: 0 }),
    adminClient
      ? adminClient
          .from('ledger_accounts')
          .select('id')
          .eq('account_type', 'respondent_available')
          .eq('owner_type', 'user')
          .eq('owner_id', ctx.userId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  let completedCount = 0;
  let availableSatang = 0;
  const publishedSurveyCount = openRes.count ?? 0;
  const account = accountRes.data;

  if (adminClient) {
    const [completedRes, entriesRes] = await Promise.all([
      rp?.pseudonym_id
        ? adminClient
            .from('survey_responses')
            .select('id', { count: 'exact', head: true })
            .eq('pseudonym_id', rp.pseudonym_id)
        : Promise.resolve({ count: 0 }),
      account
        ? adminClient
            .from('ledger_entries')
            .select('direction, amount_satang')
            .eq('account_id', account.id)
        : Promise.resolve({ data: null }),
    ]);

    completedCount = completedRes.count ?? 0;
    for (const entry of entriesRes.data ?? []) {
      const amt = Number(entry.amount_satang ?? 0);
      availableSatang += entry.direction === 'CREDIT' ? amt : -amt;
    }
  }

  const completion = calculateRespondentCompletion(rp ?? {});
  const displayName =
    rp?.display_alias?.trim() || ctx.displayName || 'ผู้ตอบแบบสอบถาม';
  const initials = displayName.slice(0, 2).toUpperCase();
  const kycConfig = getIdentityProviderStatus();
  const isAgeConfirmed = Boolean(rp?.age_confirmed_18_plus || rp?.is_18_plus_declared);
  const isKycVerified = identity?.status === 'verified';

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--tb-surface-subtle)] text-lg font-bold">
            {initials}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold">{displayName}</h1>
              <StatusBadge label="โปรไฟล์ส่วนตัว" tone="neutral" />
              {isAgeConfirmed && (
                <StatusBadge label="อายุ 18+ (Self-declared)" tone="accent" />
              )}
              <StatusBadge
                label={isKycVerified ? 'ยืนยันตัวตนแล้ว' : `e-KYC: ${kycConfig.labelTh}`}
                tone={isKycVerified ? 'success' : 'neutral'}
              />
            </div>
            <p className="text-xs text-[var(--tb-text-secondary)]">
              ผู้วิจัยจะไม่เห็นชื่อจริง อีเมล เบอร์โทร หรือข้อมูลติดต่อของคุณ
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/respondent/surveys"
            className="rounded-xl bg-[var(--tb-control-selected)] px-4 py-2 text-xs font-medium text-[var(--tb-control-selected-text)] hover:opacity-90"
          >
            ดูแบบสอบถาม ({publishedSurveyCount}) →
          </Link>
          <Link
            href="/onboarding/respondent"
            className="rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-4 py-2 text-xs font-medium text-[var(--tb-text-primary)] hover:bg-[var(--tb-surface-subtle)]"
          >
            แก้ไขโปรไฟล์
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          href="/respondent/surveys"
          className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5 transition hover:border-[var(--tb-text-secondary)]"
        >
          <p className="text-xs text-[var(--tb-text-secondary)]">แบบสอบถามที่ตอบแล้ว</p>
          <p className="mt-2 text-2xl font-bold">{completedCount}</p>
          <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
            เปิดรับในระบบตอนนี้ {publishedSurveyCount} รายการ
          </p>
        </Link>

        <Link
          href="/respondent/kyc"
          className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5 transition hover:border-[var(--tb-text-secondary)]"
        >
          <p className="text-xs text-[var(--tb-text-secondary)]">สถานะยืนยันตัวตน (KYC)</p>
          <p className="mt-2 text-xl font-bold">
            {isKycVerified ? 'ยืนยันแล้ว' : 'ยังไม่ยืนยันตัวตน'}
          </p>
          <p className="mt-1 text-xs text-[var(--tb-brand-accent)]">
            ตรวจสอบรายละเอียด KYC →
          </p>
        </Link>

        <Link
          href="/respondent/wallet"
          className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5 transition hover:border-[var(--tb-text-secondary)]"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs text-[var(--tb-text-secondary)]">ยอดคงเหลือ</p>
            <StatusBadge label="Sandbox" tone="warning" />
          </div>
          <p className="mt-2 text-2xl font-bold">
            {(availableSatang / 100).toFixed(2)} ฿
          </p>
          <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
            {kycConfig.provider === 'not_configured'
              ? 'ยังไม่เชื่อมต่อระบบโอนเงินจริง'
              : 'คำนวณจากบัญชี Ledger'}
          </p>
        </Link>
      </div>

      {/* Profile Completion Bar */}
      <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">
              ความครบถ้วนของโปรไฟล์ (เพื่อการจับคู่)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
              ทำแล้ว {completion.completedSteps} จาก {completion.totalSteps} ส่วน ({completion.percent}%) — ไม่บังคับเปิดเผยข้อมูลอ่อนไหว
            </p>
          </div>
          <Link
            href="/onboarding/respondent"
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

      {/* Next Steps / Open Surveys Overview */}
      <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">งานแบบสอบถามล่าสุด</h2>
            <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
              แบบสอบถามที่ผ่านการตรวจจริยธรรมและเผยแพร่แล้วจะแสดงในเมนูแบบสอบถาม
            </p>
          </div>
          <Link
            href="/respondent/surveys"
            className="text-xs font-medium text-[var(--tb-brand-accent)] hover:underline"
          >
            ดูทั้งหมด →
          </Link>
        </div>
      </div>
    </div>
  );
}
