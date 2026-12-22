import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { createNotification } from "@/modules/notifications/service";
import { collectorFlagResponseSchema } from "@/modules/quality/schemas";

const FLAGGABLE_STATUSES = ["SUBMITTED", "PENDING_REVIEW", "UNDER_REVIEW"] as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; responseId: string }> },
) {
  const { id: projectId, responseId } = await context.params;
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
  const parsed = collectorFlagResponseSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  // Ownership check via authenticated RLS client.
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
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: response } = await adminClient
    .from("survey_responses")
    .select("id, survey_id, status, pseudonym_id")
    .eq("id", responseId)
    .eq("survey_id", survey.id)
    .maybeSingle();

  if (!response) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  if (
    !(FLAGGABLE_STATUSES as readonly string[]).includes(String(response.status))
  ) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "response_not_flaggable",
      status: response.status,
    });
  }

  // Prevent duplicate open flags on the same response.
  const { data: existingOpenFlag } = await adminClient
    .from("quality_flags")
    .select("id")
    .eq("response_id", responseId)
    .eq("status", "OPEN")
    .limit(1)
    .maybeSingle();

  if (existingOpenFlag) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "already_flagged",
    });
  }

  // Move response into UNDER_REVIEW first (if SUBMITTED/PENDING_REVIEW) so auto-approval
  // cannot settle it concurrently while a flag is being raised.
  let nextStatus = String(response.status);
  if (response.status === "SUBMITTED" || response.status === "PENDING_REVIEW") {
    const { data: transitioned, error: transitionError } = await adminClient
      .from("survey_responses")
      .update({
        status: "UNDER_REVIEW",
        updated_at: new Date().toISOString(),
      })
      .eq("id", responseId)
      .in("status", ["SUBMITTED", "PENDING_REVIEW"])
      .select("id, status")
      .maybeSingle();

    if (transitionError) {
      return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
    }
    if (!transitioned) {
      return apiError(ERROR_CODES.FORBIDDEN, 409, {
        reason: "concurrent_status_change",
      });
    }
    nextStatus = String(transitioned.status);
  }

  const { data: createdFlag, error: flagError } = await adminClient
    .from("quality_flags")
    .insert({
      response_id: responseId,
      signal_type: "manual",
      reason_code: parsed.data.reason_code,
      severity: "high",
      metadata_json: { note: parsed.data.note },
      raised_by: "researcher",
      raised_by_user_id: user.id,
      status: "OPEN",
    })
    .select("id, reason_code, status, created_at")
    .single();

  if (flagError || !createdFlag) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole: "user",
    action: "researcher.quality_flag_raised",
    entityType: "survey_responses",
    entityId: responseId,
    before: { status: response.status },
    after: {
      status: nextStatus,
      flagId: createdFlag.id,
      reasonCode: parsed.data.reason_code,
    },
  });

  if (typeof response.pseudonym_id === "string") {
    const { data: rp } = await adminClient
      .from("respondent_profiles")
      .select("user_id")
      .eq("pseudonym_id", response.pseudonym_id)
      .maybeSingle();
    if (rp?.user_id) {
      await createNotification(adminClient, {
        userId: String(rp.user_id),
        category: "quality",
        title: "คำตอบอยู่ระหว่างตรวจคุณภาพเพิ่มเติม",
        body: "ทีมงานกลางได้รับเรื่องขอตรวจสอบคุณภาพคำตอบของคุณแล้ว และจะแจ้งผลให้ทราบในหน้าประวัติการตอบ",
        href: "/history",
        metadata: { responseId, flagId: createdFlag.id },
      });
    }
  }

  return apiSuccess(
    {
      flag: {
        id: createdFlag.id,
        reasonCode: createdFlag.reason_code,
        status: createdFlag.status,
        createdAt: createdFlag.created_at,
      },
      responseStatus: nextStatus,
    },
    201,
  );
}
