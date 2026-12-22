import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { deriveProjectScopedPseudonym } from "@/lib/security/pseudonym";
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
    .select("id, owner_id")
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
    return apiSuccess({ responses: [] });
  }

  // Strictly project-scoped pseudonymized research data only — never join identity_vault,
  // identity_verifications, users.email, or payout_accounts, and exclude unpaid REJECTED_FINAL.
  const { data: responses, error } = await adminClient
    .from("survey_responses")
    .select(
      "id, pseudonym_id, status, attempt_number, duration_seconds, started_at, submitted_at, quality_flags(id, reason_code, metadata_json, created_at), response_answers(question_id, answer_json)",
    )
    .eq("survey_id", survey.id)
    .not("submitted_at", "is", null)
    .not("status", "in", "(WITHDRAWN,REJECTED_FINAL)")
    .order("started_at", { ascending: false })
    .limit(500);

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const normalized = (responses ?? []).map((row) => ({
    id: row.id,
    pseudonym_id: deriveProjectScopedPseudonym(
      projectId,
      typeof row.pseudonym_id === "string" ? row.pseudonym_id : null,
    ),
    status: row.status,
    attempt_number: row.attempt_number,
    duration_seconds: row.duration_seconds,
    started_at: row.started_at,
    submitted_at: row.submitted_at,
    quality_flags: Array.isArray(row.quality_flags)
      ? row.quality_flags.map((flag) => ({
          id: flag.id,
          reason_code: flag.reason_code,
          note: null as string | null,
          created_at: flag.created_at,
        }))
      : [],
    response_answers: row.response_answers ?? [],
  }));

  return apiSuccess({ responses: normalized });
}
