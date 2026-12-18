import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/features/auth/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { HistoryClient, type HistoryItem } from '@/components/history/HistoryClient';

export const dynamic = 'force-dynamic';

export default async function ResponseHistoryPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=/history');

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();

  const { data: profile, error: profileError } = await supabase
    .from('respondent_profiles')
    .select('pseudonym_id')
    .eq('user_id', ctx.userId)
    .maybeSingle();

  if (profileError) {
    return (
      <HistoryClient
        initialHistory={[]}
        initialError="ไม่สามารถโหลดประวัติการตอบแบบสอบถามได้ กรุณาลองใหม่อีกครั้ง"
      />
    );
  }

  if (!profile?.pseudonym_id || !adminClient) {
    return <HistoryClient initialHistory={[]} />;
  }

  const { data: responses, error } = await adminClient
    .from('survey_responses')
    .select(
      'id, survey_id, status, started_at, submitted_at, rejected_notified_at, appeal_deadline_at, survey_versions(reward_satang_snapshot), surveys(id, research_projects(id, title, category)), quality_flags(reason_code, metadata_json, created_at), appeals(id, status, statement, created_at)',
    )
    .eq('pseudonym_id', profile.pseudonym_id)
    .order('started_at', { ascending: false })
    .limit(100);

  if (error) {
    return (
      <HistoryClient
        initialHistory={[]}
        initialError="ไม่สามารถโหลดประวัติการตอบแบบสอบถามได้ กรุณาลองใหม่อีกครั้ง"
      />
    );
  }

  const initialHistory: HistoryItem[] = (responses ?? []).map((row) => {
    const versionRel = Array.isArray(row.survey_versions)
      ? row.survey_versions[0]
      : row.survey_versions;
    const surveyRel = Array.isArray(row.surveys) ? row.surveys[0] : row.surveys;
    const rawProjects = surveyRel?.research_projects;
    const projectRel = Array.isArray(rawProjects) ? rawProjects[0] : rawProjects;

    const flags = Array.isArray(row.quality_flags)
      ? row.quality_flags.map((flag) => ({
          reason_code: flag.reason_code,
          note: null as string | null,
          created_at: flag.created_at,
        }))
      : [];

    return {
      id: row.id,
      survey_id: row.survey_id,
      status: row.status,
      started_at: row.started_at,
      submitted_at: row.submitted_at,
      rejected_notified_at: row.rejected_notified_at,
      appeal_deadline_at: row.appeal_deadline_at,
      reward_satang_snapshot:
        typeof versionRel?.reward_satang_snapshot === 'number'
          ? versionRel.reward_satang_snapshot
          : null,
      surveys: surveyRel
        ? {
            id: surveyRel.id,
            research_projects: projectRel ?? null,
          }
        : null,
      quality_flags: flags,
      appeals: row.appeals ?? [],
    };
  });

  return <HistoryClient initialHistory={initialHistory} />;
}
