import { publicationSandbox } from '@/modules/surveys/sandbox';
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { buildScopedIdempotencyKey } from "@/lib/security/hardening";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import {
  buildTopupEntries,
  postLedgerTransaction,
} from "@/modules/ledger/service";
import { createProviders } from "@/providers";

const topupSchema = z
  .object({
    amount_satang: z.number().int().positive().max(100_000_000),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!publicationSandbox()) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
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
    .select("id")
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
    .select("external_ref, amount_satang, status, mode")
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
        transactionId: existingLedger?.id ?? null,
        externalRef: existingPayment.external_ref,
        amountSatang: Number(existingPayment.amount_satang),
        mode: existingMode,
        isMock: existingMode === "sandbox",
        replayed: true,
      },
      200,
      { isMock: existingMode === "sandbox", mode: existingMode },
    );
  }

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
