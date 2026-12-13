import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { createSupabaseServerClient } from "@/lib/supabase/v1";
import { targetingUpdateSchema } from "@/modules/surveys/schemas";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = targetingUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: project } = await supabase
    .from("research_projects")
    .select("id")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: survey } = await supabase
    .from("surveys")
    .select("id")
    .eq("project_id", projectId)
    .maybeSingle();

  if (!survey) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: latestVersion } = await supabase
    .from("survey_versions")
    .select("id, is_locked")
    .eq("survey_id", survey.id)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!latestVersion) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  if (latestVersion.is_locked) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "cannot_modify_locked_version_targeting",
    });
  }

  const { error: critErr } = await supabase
    .from("target_criteria")
    .upsert(
      {
        survey_version_id: latestVersion.id,
        criteria_json: parsed.data.criteria_json,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "survey_version_id" },
    );

  if (critErr) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  await supabase
    .from("quotas")
    .delete()
    .eq("survey_version_id", latestVersion.id);

  const { data: quotas, error: quotaErr } = await supabase
    .from("quotas")
    .insert(
      parsed.data.quotas.map((q) => ({
        survey_version_id: latestVersion.id,
        label: q.label,
        criteria_json: q.criteria_json,
        target_count: q.target_count,
      })),
    )
    .select("id, label, target_count, reserved_count, completed_count");

  if (quotaErr) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess({
    surveyVersionId: latestVersion.id,
    criteria: parsed.data.criteria_json,
    quotas: quotas ?? [],
  });
}
