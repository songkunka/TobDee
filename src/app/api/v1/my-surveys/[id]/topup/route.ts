import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  buildScopedIdempotencyKey,
  resolveCanonicalOrigin,
  resolveSafeCallbackUrl,
} from "@/lib/security/hardening";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import {
  buildTopupEntries,
  postLedgerTransaction,
} from "@/modules/ledger/service";
import {
  createOmiseTopupCharge,
  readOmiseConfig,
} from "@/modules/payment/omise";
import { evaluatePaymentGatewayReadiness } from "@/modules/payment/readiness";
import {
  createStripeTopupSession,
  readStripeConfig,
} from "@/modules/payment/stripe";
import { publicationSandbox } from "@/modules/surveys/sandbox";
import { createProviders } from "@/providers";

const topupSchema = z
  .object({
    amount_satang: z.number().int().positive().max(100_000_000),
    payment_method: z.enum(["promptpay", "card"]).optional(),
    return_url: z.string().trim().max(2048).optional(),
    card_token: z.string().trim().min(4).max(256).optional(),
  })
  .strict();

function appendQueryParam(rawUrl: string, key: string, value: string): string {
  const url = new URL(rawUrl);
  url.searchParams.set(key, value);
  return url.toString();
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  }

  const { data: project } = await supabase
    .from("research_projects")
    .select("id")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const gateway = evaluatePaymentGatewayReadiness();
  const sandboxEnabled = publicationSandbox();

  return apiSuccess({
    projectId,
    gateway: {
      enabled: gateway.enabled,
      mode: gateway.mode,
      providerLabel: gateway.providerLabel,
      supportedMethods: gateway.supportedMethods,
    },
    canTopup: gateway.enabled || sandboxEnabled,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const gatewayReadiness = evaluatePaymentGatewayReadiness();
  const liveReady = gatewayReadiness.enabled;
  const sandboxAllowed = publicationSandbox();

  if (!liveReady && !sandboxAllowed) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
      reason: gatewayReadiness.reasonCode ?? "payment_gateway_disabled",
      mode: gatewayReadiness.mode,
    });
  }

  const { id: projectId } = await context.params;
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

  const idempotencyKey = buildScopedIdempotencyKey(
    projectId,
    request.headers.get("Idempotency-Key"),
  );
  if (!idempotencyKey) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "idempotency_key_header_required",
    });
  }

  const { data: project } = await supabase
    .from("research_projects")
    .select("id, title")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = topupSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  // Enforce strict idempotency keyed on projectId + Idempotency-Key (never including amount_satang).
  const { data: existingPayment } = await adminClient
    .from("payment_transactions")
    .select("provider, external_ref, amount_satang, status, mode")
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();

  if (existingPayment) {
    if (Number(existingPayment.amount_satang) !== parsed.data.amount_satang) {
      return apiError(ERROR_CODES.FORBIDDEN, 409, {
        reason: "idempotency_payload_mismatch",
      });
    }
    const { data: existingLedger } = await adminClient
      .from("ledger_transactions")
      .select("id")
      .eq("idempotency_key", `topup:${idempotencyKey}`)
      .maybeSingle();

    const existingMode = existingPayment.mode === "live" ? "live" : "sandbox";
    return apiSuccess(
      {
        provider: String(existingPayment.provider ?? ""),
        transactionId: existingLedger?.id ?? null,
        externalRef: existingPayment.external_ref,
        amountSatang: Number(existingPayment.amount_satang),
        status: String(existingPayment.status ?? "pending"),
        mode: existingMode,
        isMock: existingMode === "sandbox",
        replayed: true,
      },
      200,
      { isMock: existingMode === "sandbox", mode: existingMode },
    );
  }

  // Live Multi-Provider Payment Gateway Path (Stripe Thailand / Omise Thailand)
  if (liveReady) {
    const paymentMethod = parsed.data.payment_method ?? "promptpay";
    const canonicalOrigin = resolveCanonicalOrigin(
      request.url,
      process.env.NEXT_PUBLIC_SITE_URL,
    );
    const defaultReturnUrl = `${canonicalOrigin}/my-surveys/${projectId}/settings?topup=return`;

    let safeReturnUrl = defaultReturnUrl;
    if (parsed.data.return_url) {
      const validated = resolveSafeCallbackUrl(
        parsed.data.return_url,
        process.env.NEXT_PUBLIC_SITE_URL,
        canonicalOrigin,
      );
      if (!validated) {
        return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
          reason: "invalid_return_url",
        });
      }
      safeReturnUrl = validated;
    }

    const projectTitle =
      typeof (project as { title?: unknown }).title === "string"
        ? String((project as { title?: unknown }).title)
        : undefined;

    if (gatewayReadiness.mode === "stripe") {
      const stripeConfig = readStripeConfig();
      if (!stripeConfig) {
        return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
          reason: "stripe_credentials_missing",
        });
      }

      let session;
      try {
        session = await createStripeTopupSession(stripeConfig, {
          projectId,
          userId: user.id,
          amountSatang: parsed.data.amount_satang,
          paymentMethod,
          idempotencyKey,
          successUrl: appendQueryParam(safeReturnUrl, "topup_status", "success"),
          cancelUrl: appendQueryParam(safeReturnUrl, "topup_status", "cancelled"),
          projectTitle,
        });
      } catch {
        return apiError(ERROR_CODES.INTERNAL_ERROR, 502, {
          reason: "stripe_session_create_failed",
        });
      }

      const { error: paymentError } = await adminClient
        .from("payment_transactions")
        .insert({
          provider: "stripe",
          external_ref: session.externalRef,
          idempotency_key: idempotencyKey,
          amount_satang: session.amountSatang,
          currency: "THB",
          status: "pending",
          mode: "live",
        });

      if (paymentError?.code === "23505") {
        return apiError(ERROR_CODES.FORBIDDEN, 409, {
          reason: "topup_already_in_progress",
        });
      }
      if (paymentError) {
        return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
      }

      await recordAuditLog({
        actorId: user.id,
        actorRole: "user",
        action: "project_wallet.topup_session_created",
        entityType: "project_wallets",
        entityId: projectId,
        after: {
          provider: "stripe",
          paymentMethod,
          externalRef: session.externalRef,
          amountSatang: session.amountSatang,
          mode: "live",
        },
      });

      return apiSuccess(
        {
          provider: "stripe" as const,
          mode: "live" as const,
          paymentMethod,
          externalRef: session.externalRef,
          checkoutUrl: session.checkoutUrl,
          qrImageUrl: null,
          expiresAt: session.expiresAt,
          amountSatang: session.amountSatang,
          status: "pending" as const,
          isMock: false,
        },
        201,
        { isMock: false, mode: "live" },
      );
    }

    if (gatewayReadiness.mode === "omise") {
      const omiseConfig = readOmiseConfig();
      if (!omiseConfig) {
        return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
          reason: "omise_credentials_missing",
        });
      }

      if (paymentMethod === "card" && !parsed.data.card_token) {
        return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
          reason: "card_token_required",
        });
      }

      let charge;
      try {
        charge = await createOmiseTopupCharge(omiseConfig, {
          projectId,
          userId: user.id,
          amountSatang: parsed.data.amount_satang,
          paymentMethod,
          idempotencyKey,
          returnUri: safeReturnUrl,
          cardToken: parsed.data.card_token,
          description: projectTitle
            ? `เติมงบโครงการ: ${projectTitle.slice(0, 100)}`
            : `เติมงบโครงการ ${projectId}`,
        });
      } catch {
        return apiError(ERROR_CODES.INTERNAL_ERROR, 502, {
          reason: "omise_charge_create_failed",
        });
      }

      const { error: paymentError } = await adminClient
        .from("payment_transactions")
        .insert({
          provider: "omise",
          external_ref: charge.externalRef,
          idempotency_key: idempotencyKey,
          amount_satang: charge.amountSatang,
          currency: "THB",
          status: "pending",
          mode: "live",
        });

      if (paymentError?.code === "23505") {
        return apiError(ERROR_CODES.FORBIDDEN, 409, {
          reason: "topup_already_in_progress",
        });
      }
      if (paymentError) {
        return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
      }

      await recordAuditLog({
        actorId: user.id,
        actorRole: "user",
        action: "project_wallet.topup_session_created",
        entityType: "project_wallets",
        entityId: projectId,
        after: {
          provider: "omise",
          paymentMethod,
          externalRef: charge.externalRef,
          amountSatang: charge.amountSatang,
          mode: "live",
        },
      });

      return apiSuccess(
        {
          provider: "omise" as const,
          mode: "live" as const,
          paymentMethod,
          externalRef: charge.externalRef,
          checkoutUrl: charge.authorizeUri,
          qrImageUrl: charge.qrImageUrl,
          expiresAt: charge.expiresAt,
          amountSatang: charge.amountSatang,
          status: "pending" as const,
          isMock: false,
        },
        201,
        { isMock: false, mode: "live" },
      );
    }

    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
      reason: "unsupported_payment_gateway_mode",
    });
  }

  // Sandbox Fallback Path (ONLY when live payment gateway is not enabled AND sandbox writes are permitted)
  const { payment } = createProviders();
  const intent = await payment.createTopupIntent({
    projectId,
    amountSatang: parsed.data.amount_satang,
    currency: "THB",
    idempotencyKey,
  });

  if (!intent.isMock || intent.mode !== "sandbox") {
    return apiError(ERROR_CODES.FORBIDDEN, 403);
  }
  if (intent.status !== "succeeded") {
    return apiError(ERROR_CODES.FORBIDDEN, 422, {
      reason: "payment_intent_not_succeeded",
      status: intent.status,
    });
  }

  const { error: paymentError } = await adminClient
    .from("payment_transactions")
    .insert({
      provider: payment.providerName,
      external_ref: intent.externalRef,
      idempotency_key: idempotencyKey,
      amount_satang: intent.amountSatang,
      currency: "THB",
      status: intent.status,
      mode: intent.mode,
    });

  if (paymentError?.code === "23505") {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "topup_already_in_progress",
    });
  }
  if (paymentError) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const txId = await postLedgerTransaction(adminClient, {
    idempotencyKey: `topup:${idempotencyKey}`,
    txType: "PROJECT_TOPUP",
    referenceType: "research_projects",
    referenceId: projectId,
    mode: intent.mode,
    createdBy: user.id,
    metadata: { externalRef: intent.externalRef },
    entries: buildTopupEntries(projectId, intent.amountSatang),
  });

  await recordAuditLog({
    actorId: user.id,
    actorRole: "user",
    action: "project_wallet.sandbox_topup",
    entityType: "project_wallets",
    entityId: projectId,
    after: { amountSatang: intent.amountSatang, txId, mode: intent.mode },
  });

  return apiSuccess(
    {
      provider: payment.providerName,
      transactionId: txId,
      externalRef: intent.externalRef,
      amountSatang: intent.amountSatang,
      mode: intent.mode,
      isMock: intent.isMock,
    },
    201,
    { isMock: intent.isMock, mode: intent.mode },
  );
}
