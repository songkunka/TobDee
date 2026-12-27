import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { runtimePolicy } from "@/lib/env";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { buildScopedIdempotencyKey } from "@/lib/security/hardening";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { DEFAULT_SYSTEM_CONFIGS } from "@/modules/config/pricing";
import {
  buildWithdrawalRequestEntries,
  postLedgerTransaction,
} from "@/modules/ledger/service";
import {
  ACTIVE_WITHDRAWAL_STATUSES,
  evaluateWithdrawalReadiness,
  parseWithdrawalPayoutMode,
} from "@/modules/wallet/withdrawals";

const withdrawalSchema = z
  .object({
    amount_satang: z.number().int().positive().max(10_000_000),
    destination_ref: z.string().trim().min(3).max(120),
  })
  .strict();

export async function POST(request: Request) {
  const rt = runtimePolicy();
  if (!rt.sandboxWrites && !rt.liveServices) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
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
    .in("key", [
      "withdrawal_payout_mode",
      "min_withdrawal_satang",
      "withdrawal_fee_satang",
      "service_fee_charging_enabled",
    ]);

  const cfg = new Map<string, unknown>(
    (configRows ?? []).map((r) => [String(r.key), r.value_json]),
  );
  const mode = parseWithdrawalPayoutMode(
    cfg.get("withdrawal_payout_mode") ?? DEFAULT_SYSTEM_CONFIGS.withdrawal_payout_mode,
  );
  const minWithdrawal = cfg.has("min_withdrawal_satang")
    ? Number(cfg.get("min_withdrawal_satang"))
    : DEFAULT_SYSTEM_CONFIGS.min_withdrawal_satang;
  const serviceFeeChargingEnabled = cfg.has("service_fee_charging_enabled")
    ? Boolean(cfg.get("service_fee_charging_enabled"))
    : DEFAULT_SYSTEM_CONFIGS.service_fee_charging_enabled;
  const configuredWithdrawalFee = cfg.has("withdrawal_fee_satang")
    ? Number(cfg.get("withdrawal_fee_satang"))
    : DEFAULT_SYSTEM_CONFIGS.withdrawal_fee_satang;
  const feeSatang = serviceFeeChargingEnabled ? configuredWithdrawalFee : 0;

  const readiness = evaluateWithdrawalReadiness({
    mode,
    liveServices: rt.liveServices,
    accountWritesAllowed: rt.accountWrites && (rt.sandboxWrites || rt.liveServices),
    minWithdrawalSatang: minWithdrawal,
    withdrawalFeeSatang: feeSatang,
  });

  if (!readiness.enabled) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
      reason: readiness.reasonCode ?? "withdrawals_disabled",
      missingRequirements: readiness.missingRequirements,
    });
  }

  if (parsed.data.amount_satang < minWithdrawal) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 422, {
      reason: "below_minimum_withdrawal",
      minWithdrawal,
    });
  }

  // Layer 1 duplicate guard: strict per-user idempotency key check.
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
    return apiSuccess(
      {
        withdrawalId: existingReq.id,
        amountSatang: Number(existingReq.amount_satang),
        feeSatang: Number(existingReq.fee_satang),
        netPayoutSatang: Number(existingReq.amount_satang),
        status: String(existingReq.status),
        payoutMode: readiness.mode,
        replayed: true,
      },
      200,
    );
  }

  // Layer 2 duplicate guard: prevent concurrent duplicate withdrawals while an active request is in flight.
  const { data: activeReq } = await adminClient
    .from("withdrawal_requests")
    .select("id, status")
    .eq("user_id", user.id)
    .in("status", [...ACTIVE_WITHDRAWAL_STATUSES])
    .limit(1)
    .maybeSingle();

  if (activeReq) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "active_withdrawal_in_progress",
      activeWithdrawalId: activeReq.id,
      activeStatus: activeReq.status,
    });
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
    .select("id, amount_satang, fee_satang, status, created_at")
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
  const ledgerMode: "sandbox" | "live" = rt.appEnv === "production" ? "live" : "sandbox";

  // Layer 3 duplicate/overdraft guard: atomic double-entry debit with row lock on respondent_available.
  try {
    await postLedgerTransaction(adminClient, {
      idempotencyKey: `wd-req:${scopedKey}`,
      txType: "WITHDRAWAL_REQUESTED",
      referenceType: "withdrawal_requests",
      referenceId: wdReq.id as string,
      mode: ledgerMode,
      createdBy: user.id,
      metadata: {
        payoutMode: readiness.mode,
        destinationRef: parsed.data.destination_ref,
      },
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

  // Never auto-complete with a mock provider.
  // In manual/batch mode, requests remain in REQUESTED until real Finance Operator settlement
  // via POST /api/v1/admin/withdrawals/[id]/decision (PROCESSING -> COMPLETED / FAILED).
  await recordAuditLog({
    actorId: user.id,
    actorRole: "user",
    action: "withdrawal.requested",
    entityType: "withdrawal_requests",
    entityId: wdReq.id as string,
    after: {
      amountSatang: parsed.data.amount_satang,
      feeSatang,
      status: "REQUESTED",
      payoutMode: readiness.mode,
    },
  });

  return apiSuccess(
    {
      withdrawalId: wdReq.id,
      amountSatang: parsed.data.amount_satang,
      feeSatang,
      netPayoutSatang: parsed.data.amount_satang,
      status: "REQUESTED",
      payoutMode: readiness.mode,
      createdAt: wdReq.created_at,
    },
    201,
  );
}
