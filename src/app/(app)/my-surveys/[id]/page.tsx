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

  const [{ data: projectRow }, { data: wallet }] = await Promise.all([
    supabase
      .from('research_projects')
      .select(
        'id, title, description, objective, category, researcher_type, institution_name, advisor_name, status, risk_level, requires_ethics_approval',
      )
      .eq('id', projectId)
      .eq('owner_id', ctx.userId)
      .maybeSingle(),
    supabase
      .from('project_wallets')
      .select('available_satang, reserved_satang')
      .eq('project_id', projectId)
      .maybeSingle(),
  ]);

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

  const { data: survey } = adminClient
    ? await adminClient
        .from('surveys')
        .select('id')
        .eq('project_id', projectId)
        .maybeSingle()
    : { data: null };

  let questionCount = 0;
  let latestVersionId: string | null = null;
  let targetCriteria: Record<string, unknown> | null = null;
  if (survey) {
    const { data: latestVersion } = await supabase
      .from('survey_versions')
      .select('id, survey_sections(questions(id)), target_criteria(criteria_json)')
      .eq('survey_id', survey.id)
      .order('version_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    latestVersionId = latestVersion ? String(latestVersion.id) : null;
    const rawTc = Array.isArray(latestVersion?.target_criteria)
      ? latestVersion?.target_criteria[0]
      : latestVersion?.target_criteria;
    if (rawTc && typeof rawTc.criteria_json === 'object' && rawTc.criteria_json !== null) {
      targetCriteria = rawTc.criteria_json as Record<string, unknown>;
    }

    const sections =
      (latestVersion?.survey_sections as Array<{
        questions?: Array<{ id: string }>;
      }> | null) ?? [];
    questionCount = sections.reduce(
      (sum, s) => sum + (s.questions?.length ?? 0),
      0,
    );
  }

  let initialAnalytics: AnalyticsData | null = {
    totalResponses: 0,
    averageDurationSeconds: 0,
    statusCounts: {},
    qualityFlagCounts: {},
    questionCount,
    quotaTarget: 0,
    quotaFilled: 0,
    availableSatang: Number(wallet?.available_satang ?? 0),
    reservedSatang: Number(wallet?.reserved_satang ?? 0),
    targetCriteria,
  };

  if (survey && adminClient) {
    const [{ data: responses }, { data: flags }, { data: quotas }] =
      await Promise.all([
        adminClient
          .from('survey_responses')
          .select('id, status, duration_seconds')
          .eq('survey_id', survey.id)
          .not('submitted_at', 'is', null)
          .not('status', 'in', '(WITHDRAWN,REJECTED_FINAL)'),
        adminClient
          .from('quality_flags')
          .select('reason_code, survey_responses!inner(survey_id)')
          .eq('survey_responses.survey_id', survey.id),
        latestVersionId
          ? adminClient
              .from('quotas')
              .select('target_count, completed_count')
              .eq('survey_version_id', latestVersionId)
          : Promise.resolve({ data: [] }),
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

    initialAnalytics = {
      totalResponses: (responses ?? []).length,
      averageDurationSeconds:
        durationCount > 0 ? Math.round(durationSum / durationCount) : 0,
      statusCounts,
      qualityFlagCounts,
      questionCount,
      quotaTarget: (quotas ?? []).reduce(
        (acc, q) => acc + Number(q.target_count ?? 0),
        0,
      ),
      quotaFilled: (quotas ?? []).reduce(
        (acc, q) => acc + Number(q.completed_count ?? 0),
        0,
      ),
      availableSatang: Number(wallet?.available_satang ?? 0),
      reservedSatang: Number(wallet?.reserved_satang ?? 0),
      targetCriteria,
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
