import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { StatusBadge } from '@/components/profile-ui/StatusBadge';
import { getAuthenticatedContext } from '@/features/auth/service';
import { calculateRespondentCompletion } from '@/modules/profiles/completion';
import { RESEARCH_CATEGORY_OPTIONS } from '@/modules/profiles/options';

export const dynamic = 'force-dynamic';

function categoryLabel(category: string) {
  return (
    RESEARCH_CATEGORY_OPTIONS.find((item) => item.value === category)?.label ??
    category
  );
}

export default async function DashboardPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=/dashboard');

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();

  const [{ data: rp }, { data: identity }, openRes, accountRes] = await Promise.all([
    supabase
      .from('respondent_profiles')
      .select(
        'pseudonym_id, display_alias, onboarding_completed_at, birth_year, age_confirmed_18_plus, gender, region, province, education_level, occupations, income_range, interests',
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
          .select(
            'id, owner_id, title, description, category, published_at, surveys(id, survey_versions(estimated_minutes, reward_satang_snapshot, status))',
          )
          .eq('status', 'PUBLISHED')
          .order('published_at', { ascending: false })
          .limit(6)
      : Promise.resolve({ data: [] }),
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
  let hasHistoryError = false;
  let recentHistory: Array<{
    id: string;
    status: string;
    started_at: string;
    reward_satang_snapshot: number | null;
    surveys: { research_projects: { title: string } | null } | null;
  }> = [];

  const openSurveys = (openRes.data ?? []).filter((p) => p.owner_id !== ctx.userId);
  const account = accountRes.data;

  if (adminClient) {
    const [completedRes, historyRes, entriesRes] = await Promise.all([
      rp?.pseudonym_id
        ? adminClient
            .from('survey_responses')
            .select('id', { count: 'exact', head: true })
            .eq('pseudonym_id', rp.pseudonym_id)
        : Promise.resolve({ count: 0 }),
      rp?.pseudonym_id
        ? adminClient
            .from('survey_responses')
            .select(
              'id, status, started_at, survey_versions(reward_satang_snapshot), surveys(research_projects(title))',
            )
            .eq('pseudonym_id', rp.pseudonym_id)
            .order('started_at', { ascending: false })
            .limit(4)
        : Promise.resolve({ data: [], error: null }),
      account
        ? adminClient
            .from('ledger_entries')
            .select('direction, amount_satang')
            .eq('account_id', account.id)
        : Promise.resolve({ data: null }),
    ]);

    completedCount = completedRes.count ?? 0;
    hasHistoryError = Boolean(historyRes && 'error' in historyRes && historyRes.error);
    recentHistory = (historyRes.data ?? []).map((row) => {
      const versionRel = Array.isArray(row.survey_versions)
        ? row.survey_versions[0]
        : row.survey_versions;
      const surveyRel = Array.isArray(row.surveys) ? row.surveys[0] : row.surveys;
      const rawProjects = surveyRel?.research_projects;
      const projectRel = Array.isArray(rawProjects) ? rawProjects[0] : rawProjects;

      return {
        id: row.id,
        status: row.status,
        started_at: row.started_at,
        reward_satang_snapshot:
          typeof versionRel?.reward_satang_snapshot === 'number'
            ? versionRel.reward_satang_snapshot
            : null,
        surveys: surveyRel
          ? { research_projects: projectRel ? { title: String(projectRel.title) } : null }
          : null,
      };
    });
    for (const entry of entriesRes.data ?? []) {
      const amt = Number(entry.amount_satang ?? 0);
      availableSatang += entry.direction === 'CREDIT' ? amt : -amt;
    }
  }

  const completion = calculateRespondentCompletion(rp ?? {});
  const displayName =
    rp?.display_alias?.trim() || ctx.displayName || 'ผู้ใช้งาน TobDee';
  const initials = displayName.slice(0, 2).toUpperCase();
  const isKycVerified = identity?.status === 'verified';
  const needsSetup = completion.percent < 100 || !isKycVerified;

  return (
    <div className="space-y-6">
      {/* 1. Welcome Section */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--tb-surface-subtle)] text-lg font-bold">
            {initials}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold">สวัสดี, {displayName}</h1>
              <StatusBadge
                label={isKycVerified ? 'ยืนยันตัวตนแล้ว' : 'ยังไม่ยืนยันตัวตน'}
                tone={isKycVerified ? 'success' : 'warning'}
              />
            </div>
            <p className="text-xs text-[var(--tb-text-secondary)]">
              เลือกตอบแบบสอบถามที่เหมาะกับคุณเพื่อสะสม Reward หรือสร้างแบบสอบถามของคุณเองได้จากบัญชีเดียว
            </p>
          </div>
        </div>

        <Link
          href="/surveys"
          className="rounded-xl bg-[var(--tb-control-selected)] px-4 py-2 text-center text-xs font-medium text-[var(--tb-control-selected-text)] hover:opacity-90"
        >
          ค้นหาแบบสอบถาม →
        </Link>
      </div>

      {/* Non-blocking Profile & KYC completion prompt */}
      {needsSetup && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface-subtle)] p-4 sm:flex-row sm:items-center">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold">
              เตรียมบัญชีให้พร้อมรับ Reward เต็มรูปแบบ
            </p>
            <p className="text-xs text-[var(--tb-text-secondary)]">
              {completion.percent < 100
                ? `โปรไฟล์การจับคู่ของคุณครบ ${completion.percent}% `
                : 'โปรไฟล์ครบถ้วนแล้ว '}
              {!isKycVerified && '· กรุณายืนยันตัวตน (KYC 18+) ก่อนเริ่มตอบแบบสอบถามและถอนเงิน'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {completion.percent < 100 && (
              <Link
                href="/onboarding"
                className="rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--tb-background)]"
              >
                เติมโปรไฟล์ ({completion.percent}%)
              </Link>
            )}
            {!isKycVerified && (
              <Link
                href="/kyc"
                className="rounded-xl bg-[var(--tb-brand-accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
              >
                ยืนยันตัวตน (KYC)
              </Link>
            )}
          </div>
        </div>
      )}

      {/* 2. Reward Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          href="/wallet"
          className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5 transition hover:border-[var(--tb-text-secondary)]"
        >
          <p className="text-xs text-[var(--tb-text-secondary)]">ยอด Reward คงเหลือ</p>
          <p className="mt-2 text-2xl font-bold">
            {(availableSatang / 100).toFixed(2)} <span className="text-sm font-normal">THB</span>
          </p>
          <p className="mt-1 text-xs text-[var(--tb-brand-accent)]">ดูและถอนเงิน →</p>
        </Link>

        <Link
          href="/surveys"
          className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5 transition hover:border-[var(--tb-text-secondary)]"
        >
          <p className="text-xs text-[var(--tb-text-secondary)]">แบบสอบถามที่เปิดรับ</p>
          <p className="mt-2 text-2xl font-bold">{openSurveys.length}</p>
          <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
            พร้อมให้คุณเข้าร่วมตอนนี้
          </p>
        </Link>

        <Link
          href="/history"
          className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5 transition hover:border-[var(--tb-text-secondary)]"
        >
          <p className="text-xs text-[var(--tb-text-secondary)]">แบบสอบถามที่เข้าร่วม</p>
          <p className="mt-2 text-2xl font-bold">{completedCount}</p>
          <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">ดูประวัติการตอบ →</p>
        </Link>
      </div>

      {/* 3 & 4. Recommended & Available Surveys (Primary Content) */}
      <section className="space-y-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">แบบสอบถามแนะนำและที่เปิดรับ</h2>
            <p className="text-xs text-[var(--tb-text-secondary)]">
              เลือกทำแบบสอบถามเพื่อรับค่าตอบแทนเข้ากระเป๋าเงินของคุณ
            </p>
          </div>
          <Link
            href="/surveys"
            className="text-xs font-medium text-[var(--tb-brand-accent)] hover:underline"
          >
            ดูทั้งหมด →
          </Link>
        </div>

        {openSurveys.length === 0 ? (
          <div className="rounded-xl bg-[var(--tb-surface-subtle)] p-6 text-center text-xs text-[var(--tb-text-secondary)]">
            ยังไม่มีแบบสอบถามที่เปิดรับในขณะนี้
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {openSurveys.slice(0, 4).map((p) => {
              const sv = Array.isArray(p.surveys) ? p.surveys[0] : p.surveys;
              const versions = (sv?.survey_versions ?? []) as Array<{
                estimated_minutes?: number;
                reward_satang_snapshot?: number;
                status?: string;
              }>;
              const pubVer = versions.find((v) => v.status === 'PUBLISHED') ?? versions[0];
              const rewardThb = ((pubVer?.reward_satang_snapshot ?? 0) / 100).toFixed(0);
              const mins = pubVer?.estimated_minutes ?? 5;

              return (
                <Link
                  key={p.id}
                  href={`/surveys?highlight=${p.id}`}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--tb-border)] p-4 transition hover:border-[var(--tb-text-secondary)]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--tb-text-secondary)]">
                        {categoryLabel(p.category)} · ~{mins} นาที
                      </span>
                      <StatusBadge label={`+${rewardThb} THB`} tone="success" />
                    </div>
                    <p className="mt-1.5 text-sm font-semibold">{p.title}</p>
                    {p.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--tb-text-secondary)]">
                        {p.description}
                      </p>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. Recent Survey History */}
      <section className="space-y-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">ประวัติการตอบล่าสุด</h2>
          <Link
            href="/history"
            className="text-xs font-medium text-[var(--tb-brand-accent)] hover:underline"
          >
            ดูทั้งหมด →
          </Link>
        </div>

        {hasHistoryError ? (
          <p className="text-xs text-red-700">
            ไม่สามารถโหลดประวัติการตอบล่าสุดได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง
          </p>
        ) : recentHistory.length === 0 ? (
          <p className="text-xs text-[var(--tb-text-secondary)]">
            ยังไม่มีประวัติการตอบแบบสอบถาม เริ่มทำแบบสอบถามแรกของคุณได้เลย
          </p>
        ) : (
          <div className="divide-y divide-[var(--tb-border)]">
            {recentHistory.map((item) => (
              <div key={item.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <p className="font-medium">
                    {item.surveys?.research_projects?.title ?? 'แบบสอบถาม'}
                  </p>
                  <p className="text-[var(--tb-text-secondary)]">
                    {new Date(item.started_at).toLocaleDateString('th-TH')}
                  </p>
                </div>
                <StatusBadge label={item.status} tone="neutral" />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 6. Subtle Create Survey CTA */}
      <section className="flex flex-col justify-between gap-3 rounded-2xl border border-dashed border-[var(--tb-border)] bg-[var(--tb-surface)] p-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-semibold">ต้องการเก็บข้อมูลหรือทำแบบสอบถามเอง?</p>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            คุณสามารถสร้างแบบสอบถาม กำหนดกลุ่มเป้าหมาย และตรวจสอบด้วย AI ได้ด้วยบัญชี TobDee เดิมทันที
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Link
            href="/my-surveys"
            className="rounded-xl border border-[var(--tb-border)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--tb-surface-subtle)]"
          >
            แบบสอบถามของฉัน
          </Link>
          <Link
            href="/my-surveys/create"
            className="rounded-xl border border-[var(--tb-brand-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--tb-brand-accent)] hover:bg-[var(--tb-surface-subtle)]"
          >
            + สร้างแบบสอบถาม
          </Link>
        </div>
      </section>
    </div>
  );
}
