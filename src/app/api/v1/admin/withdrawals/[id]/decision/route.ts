import { apiError, apiSuccess } from "@/lib/api/response";
import { runtimePolicy } from "@/lib/env";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { adminWithdrawalDecisionSchema } from "@/modules/admin/schemas";
import { recordAuditLog } from "@/modules/audit/service";
import { createNotification } from "@/modules/notifications/service";
import {
  buildWithdrawalCompletedEntries,
  buildWithdrawalFailureReversalEntries,
  postLedgerTransaction,
} from "@/modules/ledger/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: withdrawalId } = await context.params;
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
  const parsed = adminWithdrawalDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: wd } = await adminClient
    .from("withdrawal_requests")
    .select("id, user_id, amount_satang, fee_satang, status, idempotency_key")
    .eq("id", withdrawalId)
    .maybeSingle();

  if (!wd) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  // Conflict-of-interest check: operators cannot settle their own withdrawal.
  if (wd.user_id === user.id) {
    return apiError(ERROR_CODES.FORBIDDEN, 403, {
      reason: "cannot_decide_own_withdrawal",
    });
  }

  const currentStatus = String(wd.status);
  const allowedSources =
    parsed.data.decision === "START_PROCESSING"
      ? ["REQUESTED", "RISK_CHECK"]
      : ["REQUESTED", "RISK_CHECK", "PROCESSING"];

  if (!allowedSources.includes(currentStatus)) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "invalid_withdrawal_transition",
      currentStatus,
    });
  }

  const targetStatus =
    parsed.data.decision === "START_PROCESSING"
      ? "PROCESSING"
      : parsed.data.decision === "COMPLETE"
        ? "COMPLETED"
        : "FAILED";

  // Atomic optimistic CAS guard prevents concurrent double settlement or reversal.
  const { data: transitioned, error: transitionError } = await adminClient
    .from("withdrawal_requests")
    .update({
      status: targetStatus,
      failure_reason:
        targetStatus === "FAILED" ? parsed.data.failure_reason ?? null : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", withdrawalId)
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

  const ledgerMode: "sandbox" | "live" =
    runtimePolicy().appEnv === "production" ? "live" : "sandbox";
  const amountSatang = Number(wd.amount_satang);
  const feeSatang = Number(wd.fee_satang);
  const totalDebit = amountSatang + feeSatang;

  try {
    if (targetStatus === "COMPLETED") {
      await postLedgerTransaction(adminClient, {
        idempotencyKey: `wd-done:${wd.idempotency_key}`,
        txType: "WITHDRAWAL_COMPLETED",
        referenceType: "withdrawal_requests",
        referenceId: withdrawalId,
        mode: ledgerMode,
        createdBy: user.id,
        metadata: {
          transfer_ref: parsed.data.transfer_ref,
          decided_by: user.id,
        },
        entries: buildWithdrawalCompletedEntries({
          userId: String(wd.user_id),
          payoutSatang: amountSatang,
          feeSatang,
        }),
      });
    } else if (targetStatus === "FAILED") {
      await postLedgerTransaction(adminClient, {
        idempotencyKey: `wd-fail:${wd.idempotency_key}`,
        txType: "WITHDRAWAL_FAILED",
        referenceType: "withdrawal_requests",
        referenceId: withdrawalId,
        mode: ledgerMode,
        createdBy: user.id,
        metadata: {
          failure_reason: parsed.data.failure_reason,
          decided_by: user.id,
        },
        entries: buildWithdrawalFailureReversalEntries(
          String(wd.user_id),
          totalDebit,
        ),
      });
    }
  } catch {
    // Revert status if ledger posting failed so operator can inspect & retry safely.
    await adminClient
      .from("withdrawal_requests")
      .update({
        status: currentStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", withdrawalId)
      .eq("status", targetStatus);
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500, {
      reason: "ledger_posting_failed",
    });
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole,
    action: "admin.withdrawal_decision",
    entityType: "withdrawal_requests",
    entityId: withdrawalId,
    before: { status: currentStatus },
    after: {
      status: targetStatus,
      transferRef: parsed.data.transfer_ref ?? null,
      failureReason: parsed.data.failure_reason ?? null,
    },
  });

  if (targetStatus === "COMPLETED" || targetStatus === "FAILED") {
    const amountBaht = (amountSatang / 100).toLocaleString("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    await createNotification(adminClient, {
      userId: String(wd.user_id),
      category: "withdrawal",
      title:
        targetStatus === "COMPLETED"
          ? "โอนเงินรางวัลสำเร็จแล้ว"
          : "คำขอถอนเงินไม่สำเร็จ — คืนยอดแล้ว",
      body:
        targetStatus === "COMPLETED"
          ? `โอนเงินรางวัลจำนวน ฿${amountBaht} เรียบร้อยแล้ว (เลขอ้างอิง: ${parsed.data.transfer_ref ?? "-"})`
          : `ไม่สามารถโอนเงิน ฿${amountBaht} ได้ (${parsed.data.failure_reason ?? "โปรดตรวจสอบข้อมูลบัญชี"}) ระบบคืนยอดกลับเข้ากระเป๋าเงินแล้ว`,
      href: "/wallet",
      metadata: { withdrawalId, status: targetStatus },
    });
  }

  return apiSuccess({
    withdrawalId,
    status: targetStatus,
  });
}
