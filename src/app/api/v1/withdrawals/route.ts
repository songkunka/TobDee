import { runtimePolicy } from '@/lib/env';
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { buildScopedIdempotencyKey } from "@/lib/security/hardening";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { DEFAULT_SYSTEM_CONFIGS } from "@/modules/config/pricing";
import {
  buildWithdrawalCompletedEntries,
  buildWithdrawalFailureReversalEntries,
  buildWithdrawalRequestEntries,
  postLedgerTransaction,
} from "@/modules/ledger/service";
import { createProviders } from "@/providers";

const withdrawalSchema = z
  .object({
    amount_satang: z.number().int().positive().max(10_000_000),
    destination_ref: z.string().trim().min(3).max(120),
  })
  .strict();

export async function POST(request: Request) {
  if (!runtimePolicy().sandboxWrites) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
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

  const scopedKey = buildScopedIdempotencyKey(
    user.id,
    request.headers.get("Idempotency-Key"),
  );
  if (!scopedKey) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "idempotency_key_header_required",
    });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = withdrawalSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: configRows } = await adminClient
    .from("system_configs")
    .select("key, value_json")
    .in("key", ["min_withdrawal_satang", "withdrawal_fee_satang"]);

  const cfg = new Map(
    (configRows ?? []).map((r) => [r.key as string, Number(r.value_json)]),
  );
  const minWithdrawal =
    cfg.get("min_withdrawal_satang") ?? DEFAULT_SYSTEM_CONFIGS.min_withdrawal_satang;
  const feeSatang =
    cfg.get("withdrawal_fee_satang") ?? DEFAULT_SYSTEM_CONFIGS.withdrawal_fee_satang;

  if (parsed.data.amount_satang < minWithdrawal) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 422, {
      reason: "below_minimum_withdrawal",
      minWithdrawal,
    });
  }

  // Check for existing idempotent request scoped strictly to this user.
  // Never overwrite an existing withdrawal row (prevents cross-user hijack & zero-balance replay).
  const { data: existingReq } = await adminClient
    .from("withdrawal_requests")
    .select("id, user_id, amount_satang, fee_satang, status")
    .eq("user_id", user.id)
    .eq("idempotency_key", scopedKey)
    .maybeSingle();

  if (existingReq) {
    if (Number(existingReq.amount_satang) !== parsed.data.amount_satang) {
      return apiError(ERROR_CODES.FORBIDDEN, 409, {
        reason: "idempotency_payload_mismatch",
      });
    }
    if (existingReq.status === "REQUESTED") {
      return apiError(ERROR_CODES.FORBIDDEN, 409, {
        reason: "withdrawal_already_in_progress",
      });
    }
    return apiSuccess(
      {
        withdrawalId: existingReq.id,
        amountSatang: Number(existingReq.amount_satang),
        feeSatang: Number(existingReq.fee_satang),
        status: String(existingReq.status).toLowerCase(),
        mode: "sandbox",
        isMock: true,
        replayed: true,
      },
      200,
      { isMock: true, mode: "sandbox" },
    );
  }

  const { data: wdReq, error: reqErr } = await adminClient
    .from("withdrawal_requests")
    .insert({
      user_id: user.id,
      amount_satang: parsed.data.amount_satang,
      fee_satang: feeSatang,
      status: "REQUESTED",
      idempotency_key: scopedKey,
    })
    .select("id, amount_satang, fee_satang, status")
    .single();

  if (reqErr?.code === "23505") {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "withdrawal_already_in_progress",
    });
  }

  if (reqErr || !wdReq) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const totalDebit = parsed.data.amount_satang + feeSatang;

  try {
    await postLedgerTransaction(adminClient, {
      idempotencyKey: `wd-req:${scopedKey}`,
      txType: "WITHDRAWAL_REQUESTED",
      referenceType: "withdrawal_requests",
      referenceId: wdReq.id as string,
      mode: "sandbox",
      createdBy: user.id,
      entries: buildWithdrawalRequestEntries(user.id, totalDebit),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const failureReason = msg.includes("ERR_INSUFFICIENT_BALANCE")
      ? "insufficient_respondent_balance"
      : "ledger_debit_failed";

    // Mark failed immediately so rejected requests never remain orphaned in REQUESTED
    // (which would otherwise permanently block PDPA erasure).
    await adminClient
      .from("withdrawal_requests")
      .update({
        status: "FAILED",
        failure_reason: failureReason,
        updated_at: new Date().toISOString(),
      })
      .eq("id", wdReq.id);

    if (msg.includes("ERR_INSUFFICIENT_BALANCE")) {
      return apiError(ERROR_CODES.FORBIDDEN, 422, {
        reason: "insufficient_respondent_balance",
      });
    }
    if (msg.includes("ERR_IDEMPOTENCY_CONFLICT")) {
      return apiError(ERROR_CODES.FORBIDDEN, 409, {
        reason: "idempotency_payload_mismatch",
      });
    }
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const { payment } = createProviders();
  const payout = await payment.createPayout({
    withdrawalRequestId: wdReq.id as string,
    amountSatang: parsed.data.amount_satang,
    currency: "THB",
    destinationRef: parsed.data.destination_ref,
    idempotencyKey: scopedKey,
  });

  if (payout.status === "completed") {
    await postLedgerTransaction(adminClient, {
      idempotencyKey: `wd-done:${scopedKey}`,
      txType: "WITHDRAWAL_COMPLETED",
      referenceType: "withdrawal_requests",
      referenceId: wdReq.id as string,
      mode: payout.mode,
      createdBy: user.id,
      entries: buildWithdrawalCompletedEntries({
        userId: user.id,
        payoutSatang: parsed.data.amount_satang,
        feeSatang,
      }),
    });

    await adminClient
      .from("withdrawal_requests")
      .update({ status: "COMPLETED", updated_at: new Date().toISOString() })
      .eq("id", wdReq.id);
  } else if (payout.status === "failed") {
    await postLedgerTransaction(adminClient, {
      idempotencyKey: `wd-fail:${scopedKey}`,
      txType: "WITHDRAWAL_FAILED",
      referenceType: "withdrawal_requests",
      referenceId: wdReq.id as string,
      mode: payout.mode,
      createdBy: user.id,
      entries: buildWithdrawalFailureReversalEntries(user.id, totalDebit),
    });

    await adminClient
      .from("withdrawal_requests")
      .update({
        status: "FAILED",
        failure_reason: payout.failureReason ?? "sandbox_payout_failed",
        updated_at: new Date().toISOString(),
      })
      .eq("id", wdReq.id);
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole: "user",
    action: "withdrawal.sandbox_processed",
    entityType: "withdrawal_requests",
    entityId: wdReq.id as string,
    after: {
      amountSatang: parsed.data.amount_satang,
      feeSatang,
      status: payout.status,
      mode: payout.mode,
    },
  });

  return apiSuccess(
    {
      withdrawalId: wdReq.id,
      amountSatang: parsed.data.amount_satang,
      feeSatang,
      status: payout.status,
      mode: payout.mode,
      isMock: payout.isMock,
    },
    201,
    { isMock: payout.isMock, mode: payout.mode },
  );
}
