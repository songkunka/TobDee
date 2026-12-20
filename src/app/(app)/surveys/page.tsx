import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { getAuthenticatedContext } from '@/features/auth/service';
import { LoadError } from '@/components/profile-ui/WorkspaceUI';
import { SurveyList } from './SurveyList';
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
  if (!adminClient) return <LoadError label="แบบสอบถาม" />;
  {
    const { data: projects, error } = await adminClient
      .from('research_projects')
      .select(
        'id, owner_id, title, description, category, published_at, surveys(id, survey_versions(id, version_number, estimated_minutes, reward_satang_snapshot, currency, status))',
      )
      .eq('status', 'PUBLISHED')
      .order('published_at', { ascending: false });

    if (error) return <LoadError label="แบบสอบถาม" />;
    openSurveys = ((projects ?? []) as unknown as PublishedProjectRow[])
      .filter(p => p.surveys?.survey_versions?.some(v => v.status === 'PUBLISHED'));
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
            เมื่อมีรายการเผยแพร่ คุณจะดูรายละเอียดได้ที่นี่
          </p>
        </div>
      ) : (
        <SurveyList items={openSurveys.map(p => {
          const version = p.surveys?.survey_versions.filter(v => v.status === 'PUBLISHED')
            .sort((a, b) => b.version_number - a.version_number)[0];
          return {
            id: p.id, title: p.title, description: p.description, category: categoryLabel(p.category),
            minutes: version?.estimated_minutes ?? null, reward: version?.reward_satang_snapshot ?? null,
            own: p.owner_id === ctx.userId,
          };
        })} />
      )}
    </div>
  );
}
