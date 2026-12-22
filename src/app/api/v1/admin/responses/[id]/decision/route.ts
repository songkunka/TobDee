import { runtimePolicy } from '@/lib/env';
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { createNotification } from "@/modules/notifications/service";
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

  // Conflict-of-interest check: admin cannot decide on their own response or their own project's response.
  const [{ data: surveyRow }, { data: respondentRow }] = await Promise.all([
    adminClient
      .from("surveys")
      .select("project_id")
      .eq("id", response.survey_id)
      .maybeSingle(),
    response.pseudonym_id
      ? adminClient
          .from("respondent_profiles")
          .select("user_id")
          .eq("pseudonym_id", response.pseudonym_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const projectId = surveyRow?.project_id as string | undefined;
  const respondentUserId = respondentRow?.user_id as string | undefined;

  if (respondentUserId && respondentUserId === user.id) {
    return apiError(ERROR_CODES.FORBIDDEN, 403, {
      reason: "cannot_decide_own_response",
    });
  }

  if (projectId) {
    const { data: projectRow } = await adminClient
      .from("research_projects")
      .select("owner_id")
      .eq("id", projectId)
      .maybeSingle();

    if (projectRow?.owner_id === user.id) {
      return apiError(ERROR_CODES.FORBIDDEN, 403, {
        reason: "cannot_decide_own_project_response",
      });
    }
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

    // Appeal window starts ONLY when the notification is actually sent.
    const { notification } = createProviders();
    const sent = await notification.send({
      userId: respondentUserId ?? "unknown",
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

  // Atomic optimistic CAS guard prevents concurrent APPROVE + REJECT_FINAL double accounting.
  const { data: transitioned, error: transitionError } = await adminClient
    .from("survey_responses")
    .update(updatePayload)
    .eq("id", responseId)
    .eq("status", response.status)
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
  // Uses one unified terminal idempotency key per response (`decision-final:${responseId}`)
  // so reward settlement and reserve release are mutually exclusive even under replay.
  if (targetStatus === "APPROVED" || targetStatus === "REJECTED_FINAL") {
    const { data: versionRow } = await adminClient
      .from("survey_versions")
      .select("reward_satang_snapshot, platform_fee_satang_snapshot, total_cost_per_response_satang")
      .eq("id", response.survey_version_id)
      .maybeSingle();

    if (projectId && versionRow) {
      const rewardSatang = Number(versionRow.reward_satang_snapshot);
      const platformFeeSatang = Number(versionRow.platform_fee_satang_snapshot);
      const totalCostSatang = Number(versionRow.total_cost_per_response_satang);

      if (targetStatus === "APPROVED" && respondentUserId && totalCostSatang > 0) {
        await postLedgerTransaction(adminClient, {
          idempotencyKey: `decision-final:${responseId}`,
          txType: "REWARD_SETTLED",
          referenceType: "survey_responses",
          referenceId: responseId,
          mode: "sandbox",
          createdBy: user.id,
          entries: buildRewardSettlementEntries({
            projectId,
            respondentUserId,
            rewardSatang,
            platformFeeSatang,
          }),
        });
      } else if (targetStatus === "REJECTED_FINAL" && totalCostSatang > 0) {
        await postLedgerTransaction(adminClient, {
          idempotencyKey: `decision-final:${responseId}`,
          txType: "RESERVE_RELEASED",
          referenceType: "survey_responses",
          referenceId: responseId,
          mode: "sandbox",
          createdBy: user.id,
          entries: buildReserveReleaseEntries(projectId, totalCostSatang),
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

  if (respondentUserId) {
    await createNotification(adminClient, {
      userId: respondentUserId,
      category:
        targetStatus === "APPROVED"
          ? "reward"
          : response.status === "APPEAL_OPEN"
            ? "appeal"
            : "quality",
      title:
        targetStatus === "APPROVED"
          ? response.status === "APPEAL_OPEN"
            ? "อุทธรณ์ผ่าน — อนุมัติรางวัลแล้ว"
            : "คำตอบผ่านการตรวจสอบแล้ว"
          : targetStatus === "REJECTED_APPEALABLE"
            ? "คำตอบไม่ผ่านเกณฑ์ (เปิดสิทธิ์อุทธรณ์)"
            : "ผลการพิจารณาอุทธรณ์สิ้นสุดแล้ว",
      body:
        targetStatus === "APPROVED"
          ? "คำตอบของคุณผ่านการพิจารณาเรียบร้อยแล้ว ยอดรางวัลถูกโอนเข้ากระเป๋าเงินของคุณแล้ว"
          : targetStatus === "REJECTED_APPEALABLE"
            ? "คำตอบของคุณไม่ผ่านเกณฑ์คุณภาพ คุณสามารถตรวจสอบรายละเอียดและยื่นอุทธรณ์ได้ภายในระยะเวลาที่กำหนด"
            : `ผลการพิจารณาอุทธรณ์: ${parsed.data.reason_note}`,
      href: targetStatus === "APPROVED" ? "/wallet" : "/history",
      metadata: { responseId, status: targetStatus },
    });
  }

  return apiSuccess({
    responseId,
    status: targetStatus,
    rejectedNotifiedAt,
    appealDeadlineAt,
    reserveReleaseEligible: targetStatus === "REJECTED_FINAL",
  });
}
