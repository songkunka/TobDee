import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { createSupabaseAdminClient } from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import {
  buildTopupEntries,
  postLedgerTransaction,
} from "@/modules/ledger/service";
import {
  isOmiseChargeSettledThb,
  readOmiseConfig,
  verifyOmiseWebhookAndFetchCharge,
} from "@/modules/payment/omise";
import { evaluatePaymentGatewayReadiness } from "@/modules/payment/readiness";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function withNoStore(response: Response): Response {
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function POST(request: Request) {
  const readiness = evaluatePaymentGatewayReadiness();
  const omiseConfig = readOmiseConfig();

  if (!readiness.enabled || readiness.mode !== "omise" || !omiseConfig) {
    return withNoStore(
      apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
        reason: readiness.reasonCode ?? "omise_not_configured",
        mode: readiness.mode,
      }),
    );
  }

  const rawBody = await request.text();
  const sharedSecretHeader =
    request.headers.get("x-omise-webhook-secret") ??
    request.headers.get("x-webhook-secret");
  let sharedSecretQuery: string | null = null;
  try {
    sharedSecretQuery = new URL(request.url).searchParams.get("secret");
  } catch {
    sharedSecretQuery = null;
  }

  const verification = await verifyOmiseWebhookAndFetchCharge({
    config: omiseConfig,
    rawBody,
    sharedSecretHeader,
    sharedSecretQuery,
  });

  if (!verification.valid) {
    const code =
      verification.status === 401
        ? ERROR_CODES.UNAUTHENTICATED
        : ERROR_CODES.INTERNAL_ERROR;
    return withNoStore(
      apiError(code, verification.status, {
        reason: verification.reason,
      }),
    );
  }

  if (verification.ignored) {
    return withNoStore(
      apiSuccess(
        {
          received: true,
          processed: false,
          reason: verification.reason,
          eventKey: verification.eventKey,
        },
        200,
      ),
    );
  }

  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return withNoStore(apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503));
  }

  const charge = verification.charge;

  if (!isOmiseChargeSettledThb(charge)) {
    const lowered = charge.status.toLowerCase();
    if (lowered === "failed" || lowered === "expired") {
      await adminClient
        .from("payment_transactions")
        .update({ status: "failed" })
        .eq("provider", "omise")
        .eq("external_ref", charge.chargeId)
        .eq("status", "pending");
    }

    return withNoStore(
      apiSuccess(
        {
          received: true,
          processed: false,
          provider: "omise" as const,
          externalRef: charge.chargeId,
          status: charge.status,
          reason: "charge_not_settled",
        },
        200,
      ),
    );
  }

  if (!charge.projectId || !UUID_REGEX.test(charge.projectId)) {
    return withNoStore(
      apiSuccess(
        {
          received: true,
          processed: false,
          reason: "missing_project_metadata",
        },
        200,
      ),
    );
  }

  const projectId = charge.projectId;
  const createdBy =
    charge.userId && UUID_REGEX.test(charge.userId) ? charge.userId : null;

  let existingPayment: {
    id: string;
    idempotency_key: string;
    amount_satang: number;
    status: string;
  } | null = null;

  if (charge.idempotencyKey) {
    const { data } = await adminClient
      .from("payment_transactions")
      .select("id, idempotency_key, amount_satang, status")
      .eq("idempotency_key", charge.idempotencyKey)
      .maybeSingle();
    if (data) {
      existingPayment = {
        id: String(data.id),
        idempotency_key: String(data.idempotency_key),
        amount_satang: Number(data.amount_satang),
        status: String(data.status),
      };
    }
  }

  if (!existingPayment) {
    const { data } = await adminClient
      .from("payment_transactions")
      .select("id, idempotency_key, amount_satang, status")
      .eq("provider", "omise")
      .eq("external_ref", charge.chargeId)
      .maybeSingle();
    if (data) {
      existingPayment = {
        id: String(data.id),
        idempotency_key: String(data.idempotency_key),
        amount_satang: Number(data.amount_satang),
        status: String(data.status),
      };
    }
  }

  let canonicalIdempotencyKey: string;

  if (existingPayment) {
    if (existingPayment.amount_satang !== charge.amountSatang) {
      return withNoStore(
        apiError(ERROR_CODES.FORBIDDEN, 409, {
          reason: "reconciled_amount_mismatch",
        }),
      );
    }
    canonicalIdempotencyKey = existingPayment.idempotency_key;
    if (existingPayment.status !== "succeeded") {
      const { error: updateError } = await adminClient
        .from("payment_transactions")
        .update({ status: "succeeded" })
        .eq("id", existingPayment.id);
      if (updateError) {
        return withNoStore(
          apiError(ERROR_CODES.INTERNAL_ERROR, 500, {
            reason: "payment_transaction_update_failed",
          }),
        );
      }
    }
  } else {
    canonicalIdempotencyKey =
      charge.idempotencyKey ?? `omise:${charge.chargeId}`;
    const { error: insertError } = await adminClient
      .from("payment_transactions")
      .insert({
        provider: "omise",
        external_ref: charge.chargeId,
        idempotency_key: canonicalIdempotencyKey,
        amount_satang: charge.amountSatang,
        currency: "THB",
        status: "succeeded",
        mode: "live",
      });

    if (insertError && insertError.code !== "23505") {
      return withNoStore(
        apiError(ERROR_CODES.INTERNAL_ERROR, 500, {
          reason: "payment_transaction_insert_failed",
        }),
      );
    }
  }

  try {
    const txId = await postLedgerTransaction(adminClient, {
      idempotencyKey: `topup:${canonicalIdempotencyKey}`,
      txType: "PROJECT_TOPUP",
      referenceType: "research_projects",
      referenceId: projectId,
      mode: "live",
      createdBy,
      metadata: {
        provider: "omise",
        externalRef: charge.chargeId,
        reconciledStatus: charge.status,
      },
      entries: buildTopupEntries(projectId, charge.amountSatang, "omise_thailand"),
    });

    await recordAuditLog({
      actorId: createdBy,
      actorRole: "system",
      action: "project_wallet.live_topup_settled",
      entityType: "project_wallets",
      entityId: projectId,
      after: {
        provider: "omise",
        externalRef: charge.chargeId,
        amountSatang: charge.amountSatang,
        txId,
        mode: "live",
      },
    });

    return withNoStore(
      apiSuccess(
        {
          received: true,
          processed: true,
          provider: "omise" as const,
          transactionId: txId,
          externalRef: charge.chargeId,
          amountSatang: charge.amountSatang,
        },
        200,
        { isMock: false, mode: "live" },
      ),
    );
  } catch {
    return withNoStore(
      apiError(ERROR_CODES.INTERNAL_ERROR, 500, {
        reason: "omise_webhook_ledger_failed",
      }),
    );
  }
}
