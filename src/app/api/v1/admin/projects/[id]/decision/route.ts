import { publicationSandbox } from '@/modules/surveys/sandbox';
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { createNotification } from "@/modules/notifications/service";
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
  if (!publicationSandbox()) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED,503);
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
    .select("id, owner_id, title, status, requires_ethics_approval")
    .eq("id", projectId)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  if (project.owner_id === user.id) return apiError(ERROR_CODES.FORBIDDEN, 403);
  const {data: survey} = await adminClient.from('surveys').select('id').eq('project_id',projectId).maybeSingle();
  const {data: current} = survey ? await adminClient.from('survey_versions').select('id,status,is_locked')
    .eq('survey_id',survey.id).order('version_number',{ascending:false}).limit(1).maybeSingle() : {data:null};
  if (!current || current.id !== parsed.data.survey_version_id || current.status !== 'DRAFT' || current.is_locked)
    return apiError(ERROR_CODES.VALIDATION_FAILED,409);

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

  // Perform CAS status transition BEFORE recording the review row so a losing
  // concurrent request can never persist a stray APPROVED_FOR_PLATFORM row.
  const { data: changed, error: failed } = await adminClient
    .from("research_projects")
    .update({ status: targetStatus, updated_at: new Date().toISOString() })
    .eq("id", projectId)
    .eq("status", project.status)
    .select("id")
    .maybeSingle();

  if (failed) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }
  if (!changed) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "concurrent_status_change",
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

  await recordAuditLog({
    actorId: user.id,
    actorRole: "admin",
    action: "admin.project_decision",
    entityType: "research_projects",
    entityId: projectId,
    before: { status: project.status },
    after: { status: targetStatus, decision: parsed.data.decision },
  });

  const projectTitle = typeof project.title === "string" ? project.title : "โครงการของคุณ";
  await createNotification(adminClient, {
    userId: String(project.owner_id),
    category: "project",
    title:
      parsed.data.decision === "APPROVED_FOR_PLATFORM"
        ? "โครงการผ่านการอนุมัติแล้ว"
        : parsed.data.decision === "NEEDS_REVISION"
          ? "โครงการต้องแก้ไขเพิ่มเติม"
          : "โครงการไม่ผ่านการอนุมัติ",
    body:
      parsed.data.decision === "APPROVED_FOR_PLATFORM"
        ? `โครงการ "${projectTitle}" ผ่านการพิจารณาแล้ว สามารถตรวจสอบงบประมาณและกดเผยแพร่ได้ทันที`
        : `โครงการ "${projectTitle}": ${parsed.data.reason}`,
    href: `/my-surveys/${projectId}/settings`,
    metadata: { projectId, decision: parsed.data.decision },
  });

  return apiSuccess({ review, status: targetStatus });
}
