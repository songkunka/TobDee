import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { adminEthicsDocDecisionSchema } from "@/modules/admin/schemas";
import { recordAuditLog } from "@/modules/audit/service";
import { createNotification } from "@/modules/notifications/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ docId: string }> },
) {
  const { docId } = await context.params;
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

  const { data: roleRows } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .in("role", ["admin", "ethics_reviewer"]);

  if (!roleRows || roleRows.length === 0) {
    return apiError(ERROR_CODES.FORBIDDEN, 403);
  }
  const actorRole = roleRows.some((r) => r.role === "admin")
    ? "admin"
    : "ethics_reviewer";

  const body: unknown = await request.json().catch(() => null);
  const parsed = adminEthicsDocDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: doc } = await adminClient
    .from("ethics_documents")
    .select(
      "id, project_id, uploaded_by, approved_version_id, status, expiry_date",
    )
    .eq("id", docId)
    .maybeSingle();

  if (!doc) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: project } = await adminClient
    .from("research_projects")
    .select("id, owner_id, title, status")
    .eq("id", doc.project_id)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  // Conflict-of-interest check: reviewer cannot approve their own uploaded doc or own project.
  if (doc.uploaded_by === user.id || project.owner_id === user.id) {
    return apiError(ERROR_CODES.FORBIDDEN, 403, {
      reason: "cannot_review_own_project_document",
    });
  }

  if (doc.status !== "UPLOADED") {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "document_already_decided",
      status: doc.status,
    });
  }

  const effectiveExpiry =
    parsed.data.expiry_date !== undefined
      ? parsed.data.expiry_date
      : (doc.expiry_date as string | null);

  // Atomic optimistic CAS guard on ethics_documents.
  const { data: updatedDoc, error: docErr } = await adminClient
    .from("ethics_documents")
    .update({
      status: parsed.data.decision,
      expiry_date: effectiveExpiry,
      updated_at: new Date().toISOString(),
    })
    .eq("id", docId)
    .eq("status", "UPLOADED")
    .select("id, status, expiry_date")
    .maybeSingle();

  if (docErr) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }
  if (!updatedDoc) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "concurrent_status_change",
    });
  }

  // Resolve survey_version_id for ethics_reviews (needed by Publish Gate).
  let surveyVersionId =
    typeof doc.approved_version_id === "string" ? doc.approved_version_id : null;
  if (!surveyVersionId) {
    const { data: survey } = await adminClient
      .from("surveys")
      .select("id")
      .eq("project_id", project.id)
      .maybeSingle();
    if (survey) {
      const { data: latestVersion } = await adminClient
        .from("survey_versions")
        .select("id")
        .eq("survey_id", survey.id)
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle();
      surveyVersionId = latestVersion ? String(latestVersion.id) : null;
    }
  }

  const reviewDecision =
    parsed.data.decision === "VERIFIED" ? "APPROVED" : parsed.data.decision;

  if (surveyVersionId) {
    await adminClient.from("ethics_reviews").insert({
      project_id: project.id,
      survey_version_id: surveyVersionId,
      reviewer_id: user.id,
      decision: reviewDecision,
      reason: parsed.data.reason,
      expiry_date: effectiveExpiry,
    });
  }

  // Advance project status cleanly when project is awaiting ethics document review.
  let nextProjectStatus = String(project.status);
  if (
    project.status === "DOCUMENT_REVIEW" ||
    project.status === "WAITING_FOR_DOCUMENTS"
  ) {
    if (parsed.data.decision === "VERIFIED") {
      const { count: remainingUploaded } = await adminClient
        .from("ethics_documents")
        .select("id", { count: "exact", head: true })
        .eq("project_id", project.id)
        .eq("status", "UPLOADED");

      if ((remainingUploaded ?? 0) === 0) {
        const { data: moved } = await adminClient
          .from("research_projects")
          .update({
            status: "ADMIN_REVIEW",
            updated_at: new Date().toISOString(),
          })
          .eq("id", project.id)
          .in("status", ["DOCUMENT_REVIEW", "WAITING_FOR_DOCUMENTS"])
          .select("status")
          .maybeSingle();
        if (moved) nextProjectStatus = String(moved.status);
      }
    } else {
      const targetProjStatus =
        parsed.data.decision === "REJECTED" ? "REJECTED" : "NEEDS_REVISION";
      const { data: moved } = await adminClient
        .from("research_projects")
        .update({
          status: targetProjStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", project.id)
        .in("status", ["DOCUMENT_REVIEW", "WAITING_FOR_DOCUMENTS"])
        .select("status")
        .maybeSingle();
      if (moved) nextProjectStatus = String(moved.status);
    }
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole,
    action: "admin.ethics_doc_decision",
    entityType: "ethics_documents",
    entityId: docId,
    before: { docStatus: doc.status, projectStatus: project.status },
    after: {
      docStatus: updatedDoc.status,
      projectStatus: nextProjectStatus,
      reviewDecision,
      expiryDate: effectiveExpiry,
    },
  });

  const projectTitle = typeof project.title === "string" ? project.title : "โครงการของคุณ";
  await createNotification(adminClient, {
    userId: String(project.owner_id),
    category: "project",
    title:
      parsed.data.decision === "VERIFIED"
        ? "เอกสารจริยธรรมผ่านการตรวจสอบแล้ว"
        : parsed.data.decision === "NEEDS_REVISION"
          ? "ขอเอกสารจริยธรรมเพิ่มเติม"
          : "เอกสารจริยธรรมไม่ผ่านการรับรอง",
    body:
      parsed.data.decision === "VERIFIED"
        ? `เอกสารของโครงการ "${projectTitle}" ผ่านการตรวจสอบเรียบร้อยแล้ว`
        : `โครงการ "${projectTitle}": ${parsed.data.reason}`,
    href: `/my-surveys/${project.id}/settings#ethics`,
    metadata: { docId, projectId: project.id, decision: parsed.data.decision },
  });

  return apiSuccess({
    docId,
    status: updatedDoc.status,
    reviewDecision,
    projectStatus: nextProjectStatus,
  });
}
