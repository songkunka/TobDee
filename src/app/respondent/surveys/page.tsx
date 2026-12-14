import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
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

export default async function RespondentSurveysPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/respondent/surveys');

  const { data: rp } = await supabase
    .from('respondent_profiles')
    .select('pseudonym_id')
    .eq('user_id', user.id)
    .maybeSingle();

  let openSurveys: PublishedProjectRow[] = [];
  let myResponses: {
    id: string;
    status: string;
    created_at: string;
    survey_id: string;
  }[] = [];

  const adminClient = createSupabaseAdminClient();
  if (adminClient) {
    const { data: projects } = await adminClient
      .from('research_projects')
      .select(
        'id, title, description, category, published_at, surveys(id, survey_versions(id, version_number, estimated_minutes, reward_satang_snapshot, currency, status))',
      )
      .eq('status', 'PUBLISHED')
      .order('published_at', { ascending: false });

    openSurveys = (projects ?? []) as unknown as PublishedProjectRow[];

    if (rp?.pseudonym_id) {
      const { data: responses } = await adminClient
        .from('survey_responses')
        .select('id, status, created_at, survey_id')
        .eq('pseudonym_id', rp.pseudonym_id)
        .order('created_at', { ascending: false })
        .limit(20);
      myResponses = responses ?? [];
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold">แบบสอบถาม</h1>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            รายการแบบสอบถามที่ผ่านการตรวจสอบและเปิดรับคำตอบอยู่ในขณะนี้
          </p>
        </div>
        <Link
          href="/respondent/profile"
          className="text-xs font-medium text-[var(--tb-brand-accent)] hover:underline"
        >
          อัปเดตโปรไฟล์จับคู่ →
        </Link>
      </div>

      {/* Open Surveys */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--tb-text-primary)]">
          เปิดรับคำตอบ ({openSurveys.length})
        </h2>

        {openSurveys.length === 0 ? (
          <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-8 text-center">
            <p className="text-sm font-medium">ยังไม่มีแบบสอบถามที่เปิดรับในขณะนี้</p>
            <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
              กรอกโปรไฟล์การจับคู่ให้ครบถ้วนไว้ก่อน เมื่อมีงานวิจัยที่ตรงเกณฑ์ ระบบจะแสดงที่นี่
            </p>
            <Link
              href="/onboarding/respondent"
              className="mt-4 inline-block rounded-xl bg-[var(--tb-control-selected)] px-4 py-2 text-xs font-medium text-[var(--tb-control-selected-text)]"
            >
              ตั้งค่าโปรไฟล์จับคู่ →
            </Link>
          </div>
        ) : (
          <div className="grid gap-3">
            {openSurveys.map((project) => {
              const latestVersion =
                project.surveys?.survey_versions?.[0] ?? null;
              const rewardBaht =
                typeof latestVersion?.reward_satang_snapshot === 'number'
                  ? (latestVersion.reward_satang_snapshot / 100).toFixed(2)
                  : null;
              return (
                <div
                  key={project.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold">{project.title}</h3>
                      <StatusBadge
                        label={categoryLabel(project.category)}
                        tone="neutral"
                      />
                    </div>
                    {project.description && (
                      <p className="text-xs text-[var(--tb-text-secondary)]">
                        {project.description}
                      </p>
                    )}
                    <p className="text-xs text-[var(--tb-text-secondary)]">
                      {latestVersion?.estimated_minutes
                        ? `ใช้เวลาประมาณ ${latestVersion.estimated_minutes} นาที`
                        : 'ใช้เวลาสั้นๆ'}
                      {rewardBaht ? ` · ค่าตอบแทน ${rewardBaht} ฿` : ''}
                    </p>
                  </div>
                  <StatusBadge label="พร้อมรับคำตอบ" tone="success" />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Response History */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--tb-text-primary)]">
          ประวัติการตอบแบบสอบถาม ({myResponses.length})
        </h2>

        {myResponses.length === 0 ? (
          <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6 text-center text-xs text-[var(--tb-text-secondary)]">
            ยังไม่มีประวัติการตอบแบบสอบถาม (แสดงเฉพาะข้อมูลจริงจากฐานข้อมูล)
          </div>
        ) : (
          <div className="divide-y divide-[var(--tb-border)] rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)]">
            {myResponses.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between px-5 py-3.5 text-sm"
              >
                <div>
                  <p className="font-medium">แบบสอบถาม #{item.survey_id.slice(0, 8)}</p>
                  <p className="text-xs text-[var(--tb-text-secondary)]">
                    {new Date(item.created_at).toLocaleDateString('th-TH')}
                  </p>
                </div>
                <StatusBadge label={item.status} tone="neutral" />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
