import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { getAuthenticatedContext } from '@/features/auth/service';
import { StatusBadge } from '@/components/profile-ui/StatusBadge';
import { RESEARCH_CATEGORY_OPTIONS } from '@/modules/profiles/options';

export const dynamic = 'force-dynamic';

interface SurveyVersionItem {
  id: string;
  version_number: number;
  estimated_minutes: number | null;
  reward_satang_snapshot: number | null;
  currency: string | null;
  status: string;
}

interface PublishedProjectRow {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  category: string;
  published_at: string | null;
  surveys: {
    id: string;
    survey_versions: SurveyVersionItem[];
  } | null;
}

function categoryLabel(category: string) {
  return (
    RESEARCH_CATEGORY_OPTIONS.find((item) => item.value === category)?.label ??
    category
  );
}

export default async function UnifiedSurveysPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=/surveys');

  const supabase = await createSupabaseServerClient();

  const [{ data: rp }, { data: identity }] = await Promise.all([
    supabase
      .from('respondent_profiles')
      .select('pseudonym_id')
      .eq('user_id', ctx.userId)
      .maybeSingle(),
    supabase
      .from('identity_verifications')
      .select('status')
      .eq('user_id', ctx.userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  let openSurveys: PublishedProjectRow[] = [];
  const adminClient = createSupabaseAdminClient();
  if (adminClient) {
    const { data: projects } = await adminClient
      .from('research_projects')
      .select(
        'id, owner_id, title, description, category, published_at, surveys(id, survey_versions(id, version_number, estimated_minutes, reward_satang_snapshot, currency, status))',
      )
      .eq('status', 'PUBLISHED')
      .order('published_at', { ascending: false });

    openSurveys = (projects ?? []) as unknown as PublishedProjectRow[];
  }

  const isKycVerified = identity?.status === 'verified';

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold">แบบสอบถามที่เปิดรับ</h1>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            เลือกแบบสอบถามที่เหมาะกับคุณเพื่อสะสมค่าตอบแทนเข้ากระเป๋าเงิน
          </p>
        </div>
        <Link
          href="/history"
          className="text-xs font-medium text-[var(--tb-brand-accent)] hover:underline"
        >
          ดูประวัติการตอบของคุณ →
        </Link>
      </div>

      {(!rp?.pseudonym_id || !isKycVerified) && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface-subtle)] p-4 sm:flex-row sm:items-center">
          <p className="text-xs text-[var(--tb-text-secondary)]">
            ต้องมีโปรไฟล์ผู้ตอบและยืนยันตัวตน (KYC 18+) ก่อนเริ่มตอบแบบสอบถามเพื่อรับค่าตอบแทน
          </p>
          <div className="flex gap-2">
            {!rp?.pseudonym_id && (
              <Link
                href="/onboarding"
                className="rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-3 py-1.5 text-xs font-medium"
              >
                ตั้งค่าโปรไฟล์
              </Link>
            )}
            {!isKycVerified && (
              <Link
                href="/kyc"
                className="rounded-xl bg-[var(--tb-brand-accent)] px-3 py-1.5 text-xs font-medium text-white"
              >
                ยืนยันตัวตน (KYC)
              </Link>
            )}
          </div>
        </div>
      )}

      {openSurveys.length === 0 ? (
        <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-8 text-center">
          <p className="text-sm font-medium">ยังไม่มีแบบสอบถามที่เปิดรับในขณะนี้</p>
          <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
            เมื่อมีแบบสอบถามใหม่ที่ตรงกับโปรไฟล์ของคุณ ระบบจะแสดงที่นี่ทันที
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {openSurveys.map((p) => {
            const isOwn = p.owner_id === ctx.userId;
            const versions = p.surveys?.survey_versions ?? [];
            const pubVer = versions.find((v) => v.status === 'PUBLISHED') ?? versions[0];
            const rewardThb = ((pubVer?.reward_satang_snapshot ?? 0) / 100).toFixed(0);
            const mins = pubVer?.estimated_minutes ?? 5;

            return (
              <div
                key={p.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--tb-text-secondary)]">
                      {categoryLabel(p.category)} · ~{mins} นาที
                    </span>
                    <StatusBadge label={`+${rewardThb} THB`} tone="success" />
                  </div>
                  <h2 className="text-sm font-semibold">{p.title}</h2>
                  {p.description && (
                    <p className="line-clamp-2 text-xs text-[var(--tb-text-secondary)]">
                      {p.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2">
                  {isOwn ? (
                    <span className="text-xs font-medium text-[var(--tb-text-secondary)]">
                      แบบสอบถามของคุณ (ไม่สามารถตอบเองได้)
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-[var(--tb-brand-accent)]">
                      พร้อมเข้าร่วมผ่าน API `/api/v1/surveys/{p.surveys?.id}/start`
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
