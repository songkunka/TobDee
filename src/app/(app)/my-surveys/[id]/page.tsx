import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/features/auth/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import {
  ManageSurveyProjectClient,
  type AnalyticsData,
  type ProjectDetail,
} from '@/components/surveys/ManageSurveyProjectClient';

export const dynamic = 'force-dynamic';

export default async function ManageSurveyProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect(`/login?next=/my-surveys/${projectId}`);

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();

  const { data: projectRow } = await supabase
    .from('research_projects')
    .select(
      'id, title, description, objective, category, researcher_type, institution_name, advisor_name, status, risk_level, requires_ethics_approval',
    )
    .eq('id', projectId)
    .eq('owner_id', ctx.userId)
    .maybeSingle();

  if (!projectRow) {
    return (
      <ManageSurveyProjectClient
        projectId={projectId}
        initialProject={null}
        initialAnalytics={null}
      />
    );
  }

  const initialProject = projectRow as ProjectDetail;

  const {data:survey} = adminClient ? await adminClient.from('surveys').select('id').eq('project_id',projectId).maybeSingle() : {data:null};
  let initialAnalytics: AnalyticsData | null = null;

  if (survey && adminClient) {
    const [{ data: responses }, { data: flags }] = await Promise.all([
      adminClient
        .from('survey_responses')
        .select('id, status, duration_seconds')
        .eq('survey_id', survey.id),
      adminClient
        .from('quality_flags')
        .select('reason_code, survey_responses!inner(survey_id)')
        .eq('survey_responses.survey_id', survey.id),
    ]);

    const statusCounts: Record<string, number> = {};
    let durationSum = 0;
    let durationCount = 0;

    for (const r of responses ?? []) {
      const st = String(r.status);
      statusCounts[st] = (statusCounts[st] ?? 0) + 1;
      if (typeof r.duration_seconds === 'number' && r.duration_seconds > 0) {
        durationSum += r.duration_seconds;
        durationCount += 1;
      }
    }

    const qualityFlagCounts: Record<string, number> = {};
    for (const f of flags ?? []) {
      const code = String(f.reason_code);
      qualityFlagCounts[code] = (qualityFlagCounts[code] ?? 0) + 1;
    }

    if (responses && flags) initialAnalytics = {
      totalResponses: (responses ?? []).length,
      averageDurationSeconds:
        durationCount > 0 ? Math.round(durationSum / durationCount) : 0,
      statusCounts,
      qualityFlagCounts,
    };
  }

  return (
    <ManageSurveyProjectClient
      projectId={projectId}
      initialProject={initialProject}
      initialAnalytics={initialAnalytics}
    />
  );
}
