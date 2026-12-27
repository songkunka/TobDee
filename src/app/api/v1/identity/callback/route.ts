import { apiError } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { evaluateIdentityVerificationReadiness } from "@/modules/identity/readiness";
import { parseThaiDCallbackParams } from "@/modules/identity/thaid-rp";

/**
 * Isolated ThaID RP OIDC callback endpoint.
 * Remains strictly closed (503) until DOPA ThaID RP authorization and credentials
 * are explicitly configured and verified.
 */
export async function GET(request: Request) {
  const readiness = evaluateIdentityVerificationReadiness();
  if (!readiness.enabled || readiness.mode !== "thaid_rp") {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
      reason: readiness.reasonCode ?? "thaid_rp_not_authorized",
      missingRequirements: readiness.missingRequirements,
    });
  }

  const parsed = parseThaiDCallbackParams(new URL(request.url));
  if (!parsed.ok) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: parsed.errorCode,
    });
  }

  const cookieHeader = request.headers.get("cookie") ?? "";
  const match = cookieHeader.match(/(?:^|;\s*)tobdee_thaid_pkce=([^;]+)/);
  if (!match) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "missing_pkce_state_cookie",
    });
  }

  let stored: { state?: string; codeVerifier?: string; userId?: string } | null = null;
  try {
    stored = JSON.parse(Buffer.from(match[1], "base64url").toString("utf8"));
  } catch {
    stored = null;
  }

  if (!stored?.state || stored.state !== parsed.state || !stored.codeVerifier) {
    return apiError(ERROR_CODES.FORBIDDEN, 403, {
      reason: "invalid_oauth_state",
    });
  }

  // Token exchange and claim verification are activated only after DOPA RP UAT sign-off
  // with the verified issuer token endpoint and JWKS keys.
  return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
    reason: "thaid_token_exchange_pending_dopa_uat",
  });
}
