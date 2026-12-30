import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import * as supabaseV1 from "@/lib/supabase/v1";
import {
  fetchDiditDecision,
  parseDiditDecision,
  readDiditConfig,
  verifyDiditWebhookSignature,
} from "@/modules/identity/didit";
import { evaluateIdentityVerificationReadiness } from "@/modules/identity/readiness";
import { finalizeIdentityVerification } from "@/modules/identity/service";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function withNoStore(response: Response): Response {
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function POST(request: Request) {
  const readiness = evaluateIdentityVerificationReadiness();
  const diditConfig = readDiditConfig();
  if (!readiness.enabled || readiness.mode !== "didit" || !diditConfig) {
    return withNoStore(
      apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
        reason: readiness.reasonCode ?? "identity_verification_disabled",
        mode: readiness.mode,
      }),
    );
  }

  const rawBody = await request.text();
  const sig = verifyDiditWebhookSignature({
    rawBody,
    signatureHeader: request.headers.get("x-signature-v2"),
    previousSignatureHeader: request.headers.get("x-signature-v2-previous"),
    timestampHeader: request.headers.get("x-timestamp"),
    secret: diditConfig.webhookSecret,
    previousSecret: diditConfig.webhookSecretPrevious,
  });

  if (!sig.valid) {
    return withNoStore(
      apiError(ERROR_CODES.UNAUTHENTICATED, 401, {
        reason: sig.reason,
      }),
    );
  }

  const admin =
    typeof supabaseV1.createSupabaseAdminClient === "function"
      ? supabaseV1.createSupabaseAdminClient()
      : null;
  if (!admin) {
    return withNoStore(apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503));
  }

  let parsed = parseDiditDecision(sig.payload);
  const sessionId = parsed.sessionId;

  // If webhook carries an Approved status without nested ID claims, fetch the authoritative
  // full decision server-to-server from Didit v3 before evaluating age and duplicate hash.
  if (parsed.outcome === "verified" && !parsed.claims && sessionId) {
    try {
      const authoritativeDecision = await fetchDiditDecision(diditConfig, sessionId);
      parsed = parseDiditDecision(authoritativeDecision);
    } catch {
      return withNoStore(
        apiError(ERROR_CODES.INTERNAL_ERROR, 502, {
          reason: "didit_decision_fetch_failed",
        }),
      );
    }
  }

  // Resolve target userId from vendor_data (UUID) or pending session lookup.
  let userId: string | null =
    parsed.vendorData && UUID_REGEX.test(parsed.vendorData)
      ? parsed.vendorData
      : null;

  if (!userId && sessionId) {
    const { data: sessionRow } = await admin
      .from("identity_verifications")
      .select("user_id")
      .eq("provider", "didit")
      .eq("provider_ref", sessionId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then((res) => res, () => ({ data: null }));

    const matchedUserId = (sessionRow as { user_id?: string } | null)?.user_id;
    if (matchedUserId && UUID_REGEX.test(matchedUserId)) {
      userId = matchedUserId;
    }
  }

  if (!userId) {
    return withNoStore(
      apiSuccess(
        {
          received: true,
          processed: false,
          reason: "unknown_session",
        },
        200,
      ),
    );
  }

  if (parsed.outcome === "pending") {
    return withNoStore(
      apiSuccess(
        {
          received: true,
          processed: true,
          status: "pending",
        },
        200,
      ),
    );
  }

  try {
    const result = await finalizeIdentityVerification({
      userId,
      provider: "didit",
      sessionId,
      outcome: parsed.outcome,
      claims: parsed.claims,
      rejectionReason: parsed.rejectionReason,
      actorRole: "system",
      adminClient: admin,
    });

    return withNoStore(
      apiSuccess(
        {
          received: true,
          processed: true,
          status: result.status,
          rejectionReason: result.rejectionReason,
        },
        200,
      ),
    );
  } catch {
    return withNoStore(
      apiError(ERROR_CODES.INTERNAL_ERROR, 500, {
        reason: "didit_webhook_processing_failed",
      }),
    );
  }
}
