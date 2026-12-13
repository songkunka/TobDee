import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { FLAG_REASON_CODES } from "@/modules/quality/lifecycle";

const flagSchema = z
  .object({
    reason_code: z.enum(FLAG_REASON_CODES),
    severity: z.enum(["low", "medium", "high"]).default("medium"),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

/**
 * Researcher Flag-Only Endpoint (Architecture v2 Refinement 6.4).
 * Researchers may NEVER reject responses or reclaim rewards directly.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: responseId } = await context.params;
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

  const body: unknown = await request.json().catch(() => null);
  const parsed = flagSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: response } = await adminClient
    .from("survey_responses")
    .select("id, survey_id, status, quality_review_ends_at")
    .eq("id", responseId)
    .maybeSingle();

  if (!response) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  // Verify requester owns the project.
  const { data: survey } = await adminClient
    .from("surveys")
    .select("project_id")
    .eq("id", response.survey_id)
    .maybeSingle();

  const { data: project } = survey
    ? await adminClient
        .from("research_projects")
        .select("id, owner_id")
        .eq("id", survey.project_id)
        .eq("owner_id", user.id)
        .maybeSingle()
    : { data: null };

  if (!project) {
    return apiError(ERROR_CODES.FORBIDDEN, 403);
  }

  if (response.status !== "PENDING_REVIEW" && response.status !== "UNDER_REVIEW") {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "response_not_flaggable_in_current_status",
      status: response.status,
    });
  }

  if (
    response.quality_review_ends_at &&
    Date.now() > Date.parse(response.quality_review_ends_at as string)
  ) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "quality_review_window_closed",
    });
  }

  const { data: flag, error } = await adminClient
    .from("quality_flags")
    .insert({
      response_id: responseId,
      signal_type: "researcher_manual_flag",
      reason_code: parsed.data.reason_code,
      severity: parsed.data.severity,
      metadata_json: parsed.data.note ? { note: parsed.data.note } : {},
      raised_by: "researcher",
      raised_by_user_id: user.id,
      status: "OPEN",
    })
    .select("id, reason_code, severity, status, created_at")
    .single();

  if (error || !flag) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  await adminClient
    .from("survey_responses")
    .update({ status: "UNDER_REVIEW", updated_at: new Date().toISOString() })
    .eq("id", responseId);

  await recordAuditLog({
    actorId: user.id,
    actorRole: "researcher",
    action: "response.flagged_for_review",
    entityType: "survey_responses",
    entityId: responseId,
    after: { flagId: flag.id, reason_code: flag.reason_code },
  });

  return apiSuccess(
    {
      flag,
      status: "UNDER_REVIEW",
      note: "Researcher cannot reject directly; routed to Admin review.",
    },
    201,
  );
}
