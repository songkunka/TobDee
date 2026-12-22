import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { createNotification } from "@/modules/notifications/service";
import {
  canTransitionResponseStatus,
  type ResponseStatus,
} from "@/modules/quality/lifecycle";
import { respondentAppealSchema } from "@/modules/quality/schemas";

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
  const parsed = respondentAppealSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: profile } = await supabase
    .from("respondent_profiles")
    .select("pseudonym_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!profile?.pseudonym_id) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: response } = await adminClient
    .from("survey_responses")
    .select("id, status, pseudonym_id, appeal_deadline_at")
    .eq("id", responseId)
    .eq("pseudonym_id", profile.pseudonym_id)
    .maybeSingle();

  if (!response) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const transition = canTransitionResponseStatus({
    from: response.status as ResponseStatus,
    to: "APPEAL_OPEN",
    actorRole: "user",
    appealDeadlineAt:
      typeof response.appeal_deadline_at === "string"
        ? response.appeal_deadline_at
        : null,
  });

  if (!transition.allowed) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: transition.reason,
    });
  }

  // Atomic optimistic CAS guard ensures only one appeal opens per rejected response.
  const { data: transitioned, error: transitionError } = await adminClient
    .from("survey_responses")
    .update({
      status: "APPEAL_OPEN",
      updated_at: new Date().toISOString(),
    })
    .eq("id", responseId)
    .eq("status", "REJECTED_APPEALABLE")
    .select("id")
    .maybeSingle();

  if (transitionError) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }
  if (!transitioned) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "concurrent_status_change",
    });
  }

  const { data: appeal, error: appealError } = await adminClient
    .from("appeals")
    .insert({
      response_id: responseId,
      respondent_pseudonym_id: profile.pseudonym_id,
      statement: parsed.data.statement,
      status: "OPEN",
    })
    .select("id, response_id, status, statement, created_at")
    .single();

  if (appealError?.code === "23505") {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "appeal_already_exists",
    });
  }
  if (appealError || !appeal) {
    // Roll back status if appeal insert failed unexpectedly.
    await adminClient
      .from("survey_responses")
      .update({
        status: "REJECTED_APPEALABLE",
        updated_at: new Date().toISOString(),
      })
      .eq("id", responseId)
      .eq("status", "APPEAL_OPEN");
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole: "user",
    action: "respondent.appeal_submitted",
    entityType: "appeals",
    entityId: appeal.id,
    before: { responseStatus: response.status },
    after: {
      responseId,
      responseStatus: "APPEAL_OPEN",
      appealStatus: appeal.status,
    },
  });

  await createNotification(adminClient, {
    userId: user.id,
    category: "appeal",
    title: "ส่งคำร้องอุทธรณ์เรียบร้อยแล้ว",
    body: "ทีมงานกลางได้รับคำร้องอุทธรณ์ของคุณแล้ว และจะแจ้งผลการพิจารณาให้ทราบทางนี้ทันทีเมื่อเสร็จสิ้น",
    href: "/history",
    metadata: { responseId, appealId: appeal.id },
  });

  return apiSuccess(
    {
      appeal,
      responseStatus: "APPEAL_OPEN",
    },
    201,
  );
}
