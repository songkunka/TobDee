import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { runtimePolicy } from "@/lib/env";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import {
  buildProjectRefundEntries,
  postLedgerTransaction,
} from "@/modules/ledger/service";
import { createNotification } from "@/modules/notifications/service";
import { evaluatePaymentGatewayReadiness } from "@/modules/payment/readiness";
import {
  adminRefundDecisionSchema,
  IN_FLIGHT_RESPONSE_STATUSES,
  isMissingRelationError,
} from "@/modules/payment/refunds";

const uuidSchema = z.string().uuid();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: refundId } = await context.params;
  if (!uuidSchema.safeParse(refundId).success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "invalid_refund_id",
    });
  }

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
    .in("role", ["admin", "finance_operator"]);

  if (!roleRows || roleRows.length === 0) {
    return apiError(ERROR_CODES.FORBIDDEN, 403);
  }
  const actorRole = roleRows.some((r) => r.role === "admin")
    ? "admin"
    : "finance_operator";

  const body: unknown = await request.json().catch(() => null);
  const parsed = adminRefundDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: refund, error: fetchError } = await adminClient
    .from("project_refund_requests")
    .select(
      "id, project_id, requester_user_id, amount_satang, status, idempotency_key, research_projects(id, title, owner_id)",
    )
    .eq("id", refundId)
    .maybeSingle();

  if (fetchError) {
    if (isMissingRelationError(fetchError)) {
      return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
        reason: "refund_table_migration_pending",
      });
    }
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  if (!refund) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const projRel = Array.isArray(refund.research_projects)
    ? refund.research_projects[0]
    : refund.research_projects;

  // Conflict-of-Interest guard: operators cannot decide their own refund request.
  if (
    String(refund.requester_user_id) === user.id ||
    String(projRel?.owner_id ?? "") === user.id
  ) {
    return apiError(ERROR_CODES.FORBIDDEN, 403, {
      reason: "cannot_decide_own_refund",
    });
  }

  const currentStatus = String(refund.status);
  const allowedSources =
    parsed.data.action === "approve"
      ? ["REQUESTED"]
      : ["REQUESTED", "APPROVED", "PROCESSING"];

  if (!allowedSources.includes(currentStatus)) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "invalid_refund_transition",
      currentStatus,
    });
  }

  const targetStatus =
    parsed.data.action === "approve"
      ? "APPROVED"
      : parsed.data.action === "complete"
        ? "COMPLETED"
        : "REJECTED";

  const projectId = String(refund.project_id);
  const amountSatang = Number(refund.amount_satang);

  // Re-verify no in-flight responses exist before completing a refund payout.
  if (targetStatus === "COMPLETED") {
    const { data: surveys } = await adminClient
      .from("surveys")
      .select("id")
      .eq("project_id", projectId);
    const surveyIds = (surveys ?? [])
      .map((s) => (typeof s.id === "string" ? s.id : null))
      .filter((id): id is string => Boolean(id));

    if (surveyIds.length > 0) {
      const { count } = await adminClient
        .from("survey_responses")
        .select("id", { count: "exact", head: true })
        .in("survey_id", surveyIds)
        .in("status", [...IN_FLIGHT_RESPONSE_STATUSES]);

      if (typeof count === "number" && count > 0) {
        return apiError(ERROR_CODES.FORBIDDEN, 409, {
          reason: "in_flight_responses_exist",
          inFlightResponseCount: count,
        });
      }
    }
  }

  const nowIso = new Date().toISOString();

  // Atomic optimistic CAS guard prevents concurrent double settlement.
  const { data: transitioned, error: transitionError } = await adminClient
    .from("project_refund_requests")
    .update({
      status: targetStatus,
      transfer_ref:
        targetStatus === "COMPLETED" ? parsed.data.transfer_ref ?? null : null,
      rejection_reason:
        targetStatus === "REJECTED"
          ? parsed.data.rejection_reason ?? null
          : null,
      decided_by: user.id,
      decided_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", refundId)
    .eq("status", currentStatus)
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

  let ledgerTxId: string | null = null;

  if (targetStatus === "COMPLETED") {
    const gateway = evaluatePaymentGatewayReadiness();
    const ledgerMode: "sandbox" | "live" =
      gateway.enabled || runtimePolicy().appEnv === "production"
        ? "live"
        : "sandbox";
    const clearingOwnerId = gateway.enabled
      ? `${gateway.mode}_thailand`
      : "sandbox_gateway";

    try {
      ledgerTxId = await postLedgerTransaction(adminClient, {
        idempotencyKey: `refund:${refundId}`,
        txType: "REFUND",
        referenceType: "project_refund_requests",
        referenceId: refundId,
        mode: ledgerMode,
        createdBy: user.id,
        metadata: {
          project_id: projectId,
          transfer_ref: parsed.data.transfer_ref,
          decided_by: user.id,
        },
        entries: buildProjectRefundEntries(
          projectId,
          amountSatang,
          clearingOwnerId,
        ),
      });

      await adminClient
        .from("project_refund_requests")
        .update({
          ledger_tx_id: ledgerTxId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", refundId);
    } catch (err) {
      // Revert status if ledger posting failed (e.g. insufficient balance) so operator can inspect safely.
      await adminClient
        .from("project_refund_requests")
        .update({
          status: currentStatus,
          transfer_ref: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", refundId)
        .eq("status", targetStatus);

      const message = err instanceof Error ? err.message : "";
      if (message.includes("ERR_INSUFFICIENT_BALANCE")) {
        return apiError(ERROR_CODES.FORBIDDEN, 409, {
          reason: "insufficient_project_balance",
        });
      }
      return apiError(ERROR_CODES.INTERNAL_ERROR, 500, {
        reason: "ledger_posting_failed",
      });
    }
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole,
    action: "admin.project_refund_decision",
    entityType: "project_refund_requests",
    entityId: refundId,
    before: { status: currentStatus },
    after: {
      projectId,
      amountSatang,
      status: targetStatus,
      transferRef: parsed.data.transfer_ref ?? null,
      rejectionReason: parsed.data.rejection_reason ?? null,
      ledgerTxId,
    },
  });

  if (targetStatus === "COMPLETED" || targetStatus === "REJECTED") {
    const amountBaht = (amountSatang / 100).toLocaleString("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const projectTitle = String(projRel?.title ?? "โครงการของคุณ");
    await createNotification(adminClient, {
      userId: String(refund.requester_user_id),
      category: "project",
      title:
        targetStatus === "COMPLETED"
          ? "ดำเนินการคืนงบประมาณโครงการเรียบร้อยแล้ว"
          : "คำขอคืนงบประมาณโครงการไม่ได้รับการอนุมัติ",
      body:
        targetStatus === "COMPLETED"
          ? `คืนยอดคงเหลือจำนวน ฿${amountBaht} สำหรับ "${projectTitle}" เรียบร้อยแล้ว (เลขอ้างอิง: ${parsed.data.transfer_ref ?? "-"})`
          : `คำขอคืนงบประมาณจำนวน ฿${amountBaht} สำหรับ "${projectTitle}" ถูกปฏิเสธ (${parsed.data.rejection_reason ?? "โปรดติดต่อทีมงาน"})`,
      href: `/my-surveys/${projectId}/settings`,
      metadata: { refundId, projectId, status: targetStatus },
    });
  }

  return apiSuccess({
    refundId,
    projectId,
    status: targetStatus,
    ledgerTxId,
  });
}
