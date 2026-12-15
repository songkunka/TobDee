import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await context.params;
  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  if (!supabase || !adminClient) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  }

  const { data: project } = await supabase
    .from("research_projects")
    .select("id, title, status, owner_id")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: survey } = await adminClient
    .from("surveys")
    .select("id")
    .eq("project_id", projectId)
    .maybeSingle();

  if (!survey) {
    return apiSuccess({
      projectId,
      totalResponses: 0,
      statusCounts: {},
      qualityFlagCounts: {},
      quotas: [],
      completionProgress: { targetTotal: 0, filledTotal: 0, percent: 0 },
      questionAggregates: [],
    });
  }

  const [{ data: responses }, { data: quotas }, { data: flags }] = await Promise.all([
    adminClient
      .from("survey_responses")
      .select("id, status, duration_seconds")
      .eq("survey_id", survey.id),
    adminClient
      .from("quotas")
      .select("id, label, target_count, reserved_count, completed_count")
      .eq("survey_id", survey.id),
    adminClient
      .from("quality_flags")
      .select("reason_code, survey_responses!inner(survey_id)")
      .eq("survey_responses.survey_id", survey.id),
  ]);

  const statusCounts: Record<string, number> = {};
  let durationSum = 0;
  let durationCount = 0;

  for (const r of responses ?? []) {
    const st = String(r.status);
    statusCounts[st] = (statusCounts[st] ?? 0) + 1;
    if (typeof r.duration_seconds === "number" && r.duration_seconds > 0) {
      durationSum += r.duration_seconds;
      durationCount += 1;
    }
  }

  const qualityFlagCounts: Record<string, number> = {};
  for (const f of flags ?? []) {
    const code = String(f.reason_code);
    qualityFlagCounts[code] = (qualityFlagCounts[code] ?? 0) + 1;
  }

  const quotaList = quotas ?? [];
  const targetTotal = quotaList.reduce((acc, q) => acc + Number(q.target_count ?? 0), 0);
  const filledTotal = quotaList.reduce(
    (acc, q) => acc + Number(q.completed_count ?? 0),
    0,
  );
  const percent = targetTotal > 0 ? Math.min(100, Math.round((filledTotal / targetTotal) * 100)) : 0;

  return apiSuccess({
    projectId,
    totalResponses: (responses ?? []).length,
    averageDurationSeconds:
      durationCount > 0 ? Math.round(durationSum / durationCount) : 0,
    statusCounts,
    qualityFlagCounts,
    quotas: quotaList,
    completionProgress: {
      targetTotal,
      filledTotal,
      percent,
    },
  });
}
