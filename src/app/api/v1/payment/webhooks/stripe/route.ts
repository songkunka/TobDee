import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { createSupabaseAdminClient } from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import {
  buildTopupEntries,
  postLedgerTransaction,
} from "@/modules/ledger/service";
import { evaluatePaymentGatewayReadiness } from "@/modules/payment/readiness";
import {
  parseStripeWebhookEvent,
  readStripeConfig,
  verifyStripeWebhookSignature,
} from "@/modules/payment/stripe";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const HANDLED_EVENT_TYPES = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "payment_intent.succeeded",
]);

function withNoStore(response: Response): Response {
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function POST(request: Request) {
  const readiness = evaluatePaymentGatewayReadiness();
  const stripeConfig = readStripeConfig();

  if (!readiness.enabled || readiness.mode !== "stripe" || !stripeConfig) {
    return withNoStore(
      apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
        reason: readiness.reasonCode ?? "stripe_not_configured",
        mode: readiness.mode,
      }),
    );
  }

  const rawBody = await request.text();
  const sig = verifyStripeWebhookSignature({
    rawBody,
    signatureHeader: request.headers.get("stripe-signature"),
    webhookSecret: stripeConfig.webhookSecret,
  });

  if (!sig.valid) {
    return withNoStore(
      apiError(ERROR_CODES.UNAUTHENTICATED, 401, {
        reason: sig.reason,
      }),
    );
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBody);
  } catch {
    return withNoStore(
      apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
        reason: "invalid_json_payload",
      }),
    );
  }

  const event = parseStripeWebhookEvent(rawJson);
  if (!event) {
    return withNoStore(
      apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
        reason: "invalid_stripe_event",
      }),
    );
  }

  if (!HANDLED_EVENT_TYPES.has(event.eventType)) {
    return withNoStore(
      apiSuccess(
        {
          received: true,
          processed: false,
          reason: "ignored_event_type",
          eventType: event.eventType,
        },
        200,
      ),
    );
  }

  if (!event.paid || !event.amountSatang || event.currency !== "thb") {
    return withNoStore(
      apiSuccess(
        {
          received: true,
          processed: false,
          reason: !event.paid
            ? "payment_not_paid"
            : event.currency !== "thb"
              ? "unsupported_currency"
              : "invalid_amount",
        },
        200,
      ),
    );
  }

  if (!event.externalRef || !event.projectId || !UUID_REGEX.test(event.projectId)) {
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

  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return withNoStore(apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503));
  }

  const projectId = event.projectId;
  const createdBy =
    event.userId && UUID_REGEX.test(event.userId) ? event.userId : null;

  // Resolve existing pending payment_transactions record by idempotency_key or external_ref.
  let existingPayment: {
    id: string;
    idempotency_key: string;
    amount_satang: number;
    status: string;
  } | null = null;

  if (event.idempotencyKey) {
    const { data } = await adminClient
      .from("payment_transactions")
      .select("id, idempotency_key, amount_satang, status")
      .eq("idempotency_key", event.idempotencyKey)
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
      .eq("provider", "stripe")
      .eq("external_ref", event.externalRef)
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
    if (existingPayment.amount_satang !== event.amountSatang) {
      return withNoStore(
        apiError(ERROR_CODES.FORBIDDEN, 409, {
          reason: "webhook_amount_mismatch",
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
      event.idempotencyKey ?? `stripe:${event.externalRef}`;
    const { error: insertError } = await adminClient
      .from("payment_transactions")
      .insert({
        provider: "stripe",
        external_ref: event.externalRef,
        idempotency_key: canonicalIdempotencyKey,
        amount_satang: event.amountSatang,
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
        provider: "stripe",
        externalRef: event.externalRef,
        eventId: event.eventId,
        paymentIntentId: event.paymentIntentId,
      },
      entries: buildTopupEntries(projectId, event.amountSatang, "stripe_thailand"),
    });

    await recordAuditLog({
      actorId: createdBy,
      actorRole: "system",
      action: "project_wallet.live_topup_settled",
      entityType: "project_wallets",
      entityId: projectId,
      after: {
        provider: "stripe",
        externalRef: event.externalRef,
        eventId: event.eventId,
        amountSatang: event.amountSatang,
        txId,
        mode: "live",
      },
    });

    return withNoStore(
      apiSuccess(
        {
          received: true,
          processed: true,
          provider: "stripe" as const,
          transactionId: txId,
          externalRef: event.externalRef,
          amountSatang: event.amountSatang,
        },
        200,
        { isMock: false, mode: "live" },
      ),
    );
  } catch {
    return withNoStore(
      apiError(ERROR_CODES.INTERNAL_ERROR, 500, {
        reason: "stripe_webhook_ledger_failed",
      }),
    );
  }
}
