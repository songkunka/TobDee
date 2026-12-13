import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import {
  canTransitionProjectStatus,
  type ProjectStatus,
} from "@/modules/projects/lifecycle";

const adminDecisionSchema = z
  .object({
    survey_version_id: z.string().uuid(),
    decision: z.enum(["APPROVED_FOR_PLATFORM", "NEEDS_REVISION", "REJECTED"]),
    reason: z.string().trim().min(3).max(1000),
  })
  .strict();

export async function POST(
  request: Request,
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

  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .maybeSingle();

  if (!roleRow) {
    return apiError(ERROR_CODES.FORBIDDEN, 403);
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = adminDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: project } = await adminClient
    .from("research_projects")
    .select("id, status, requires_ethics_approval")
    .eq("id", projectId)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const targetStatus: ProjectStatus =
    parsed.data.decision === "APPROVED_FOR_PLATFORM"
      ? "FUNDING_REQUIRED"
      : parsed.data.decision === "NEEDS_REVISION"
        ? "NEEDS_REVISION"
        : "REJECTED";

  const transition = canTransitionProjectStatus({
    from: project.status as ProjectStatus,
    to: targetStatus,
    actorRole: "admin",
    requireAdminReviewAllProjects: true,
    requiresEthicsApproval: Boolean(project.requires_ethics_approval),
  });

  if (!transition.allowed) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: transition.reason,
      currentStatus: project.status,
      requestedStatus: targetStatus,
    });
  }

  const { data: review, error: revErr } = await adminClient
    .from("admin_project_reviews")
    .insert({
      project_id: projectId,
      survey_version_id: parsed.data.survey_version_id,
      admin_id: user.id,
      decision: parsed.data.decision,
      reason: parsed.data.reason,
    })
    .select("id, decision, reason, created_at")
    .single();

  if (revErr || !review) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  await adminClient
    .from("research_projects")
    .update({ status: targetStatus, updated_at: new Date().toISOString() })
    .eq("id", projectId);

  await recordAuditLog({
    actorId: user.id,
    actorRole: "admin",
    action: "admin.project_decision",
    entityType: "research_projects",
    entityId: projectId,
    before: { status: project.status },
    after: { status: targetStatus, decision: parsed.data.decision },
  });

  return apiSuccess({ review, status: targetStatus });
}
