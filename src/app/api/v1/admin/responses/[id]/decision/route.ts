import { runtimePolicy } from '@/lib/env';
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { DEFAULT_SYSTEM_CONFIGS } from "@/modules/config/pricing";
import {
  buildReserveReleaseEntries,
  buildRewardSettlementEntries,
  postLedgerTransaction,
} from "@/modules/ledger/service";
import {
  FLAG_REASON_CODES,
  canTransitionResponseStatus,
  computeAppealDeadlineFromNotification,
  type ResponseStatus,
} from "@/modules/quality/lifecycle";
import { createProviders } from "@/providers";

const adminResponseDecisionSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT_APPEALABLE", "REJECT_FINAL"]),
    reason_code: z.enum(FLAG_REASON_CODES).optional(),
    reason_note: z.string().trim().min(3).max(1000),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!runtimePolicy().sandboxWrites) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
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
  const parsed = adminResponseDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: response } = await adminClient
    .from("survey_responses")
    .select("id, survey_id, survey_version_id, status, pseudonym_id, appeal_deadline_at")
    .eq("id", responseId)
    .maybeSingle();

  if (!response) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const targetStatus: ResponseStatus =
    parsed.data.decision === "APPROVE"
      ? "APPROVED"
      : parsed.data.decision === "REJECT_APPEALABLE"
        ? "REJECTED_APPEALABLE"
        : "REJECTED_FINAL";

  const check = canTransitionResponseStatus({
    from: response.status as ResponseStatus,
    to: targetStatus,
    actorRole: "admin",
    appealDeadlineAt: (response.appeal_deadline_at as string | null) ?? null,
  });

  if (!check.allowed) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, { reason: check.reason });
  }

  const updatePayload: Record<string, unknown> = {
    status: targetStatus,
    updated_at: new Date().toISOString(),
  };

  let appealDeadlineAt: string | null = null;
  let rejectedNotifiedAt: string | null = null;

  if (targetStatus === "REJECTED_APPEALABLE") {
    const { data: appealConfig } = await adminClient
      .from("system_configs")
      .select("value_json")
      .eq("key", "appeal_window_hours")
      .maybeSingle();

    const appealHours =
      Number(appealConfig?.value_json) ||
      DEFAULT_SYSTEM_CONFIGS.appeal_window_hours;

    const { data: respondent } = response.pseudonym_id
      ? await adminClient
          .from("respondent_profiles")
          .select("user_id")
          .eq("pseudonym_id", response.pseudonym_id)
          .maybeSingle()
      : { data: null };

    // Appeal window starts ONLY when the notification is actually sent.
    const { notification } = createProviders();
    const sent = await notification.send({
      userId: (respondent?.user_id as string | undefined) ?? "unknown",
      channel: "in_app",
      templateKey: "response_rejected_appealable",
      payload: {
        responseId,
        reasonCode: parsed.data.reason_code ?? null,
        appealHours,
      },
    });

    rejectedNotifiedAt = sent.sentAt;
    appealDeadlineAt = computeAppealDeadlineFromNotification(
      rejectedNotifiedAt,
      appealHours,
    );

    updatePayload.reject_reason_code = parsed.data.reason_code ?? null;
    updatePayload.reject_note = parsed.data.reason_note;
    updatePayload.rejected_notified_at = rejectedNotifiedAt;
    updatePayload.appeal_deadline_at = appealDeadlineAt;
  }

  await adminClient
    .from("survey_responses")
    .update(updatePayload)
    .eq("id", responseId);

  if (response.status === "APPEAL_OPEN") {
    await adminClient
      .from("appeals")
      .update({
        status: targetStatus === "APPROVED" ? "UPHELD" : "DENIED",
        decided_by: user.id,
        decision_note: parsed.data.reason_note,
        decided_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("response_id", responseId);
  }

  // Ledger settlement or reserve release (ONLY at APPROVED or REJECTED_FINAL).
  if (targetStatus === "APPROVED" || targetStatus === "REJECTED_FINAL") {
    const { data: surveyRow } = await adminClient
      .from("surveys")
      .select("project_id")
      .eq("id", response.survey_id)
      .maybeSingle();

    const { data: versionRow } = await adminClient
      .from("survey_versions")
      .select("reward_satang_snapshot, platform_fee_satang_snapshot, total_cost_per_response_satang")
      .eq("id", response.survey_version_id)
      .maybeSingle();

    const projectId = surveyRow?.project_id as string | undefined;
    if (projectId && versionRow) {
      if (targetStatus === "APPROVED" && response.pseudonym_id) {
        const { data: respUser } = await adminClient
          .from("respondent_profiles")
          .select("user_id")
          .eq("pseudonym_id", response.pseudonym_id)
          .maybeSingle();

        if (respUser?.user_id) {
          await postLedgerTransaction(adminClient, {
            idempotencyKey: `settle:${responseId}`,
            txType: "REWARD_SETTLED",
            referenceType: "survey_responses",
            referenceId: responseId,
            mode: "sandbox",
            createdBy: user.id,
            entries: buildRewardSettlementEntries({
              projectId,
              respondentUserId: respUser.user_id as string,
              rewardSatang: Number(versionRow.reward_satang_snapshot),
              platformFeeSatang: Number(versionRow.platform_fee_satang_snapshot),
            }),
          });
        }
      } else if (targetStatus === "REJECTED_FINAL") {
        await postLedgerTransaction(adminClient, {
          idempotencyKey: `release:${responseId}`,
          txType: "RESERVE_RELEASED",
          referenceType: "survey_responses",
          referenceId: responseId,
          mode: "sandbox",
          createdBy: user.id,
          entries: buildReserveReleaseEntries(
            projectId,
            Number(versionRow.total_cost_per_response_satang),
          ),
        });
      }
    }
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole: "admin",
    action: "admin.response_decision",
    entityType: "survey_responses",
    entityId: responseId,
    before: { status: response.status },
    after: {
      status: targetStatus,
      rejectedNotifiedAt,
      appealDeadlineAt,
      reserveReleaseEligible: targetStatus === "REJECTED_FINAL",
    },
  });

  return apiSuccess({
    responseId,
    status: targetStatus,
    rejectedNotifiedAt,
    appealDeadlineAt,
    reserveReleaseEligible: targetStatus === "REJECTED_FINAL",
  });
}
