import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { resolveSafeCallbackUrl } from "@/lib/security/hardening";
import { createSupabaseServerClient } from "@/lib/supabase/v1";
import { createPkceChallenge } from "@/modules/identity/data-minimization";
import { evaluateIdentityVerificationReadiness } from "@/modules/identity/readiness";
import {
  buildThaiDAuthorizationUrl,
  readThaiDRpConfig,
} from "@/modules/identity/thaid-rp";
import { identitySessionCreateSchema } from "@/modules/profiles/schemas";

const THAID_PKCE_COOKIE = "tobdee_thaid_pkce";

export async function POST(request: Request) {
  const readiness = evaluateIdentityVerificationReadiness();
  if (!readiness.enabled) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
      reason: readiness.reasonCode ?? "identity_verification_disabled",
      mode: readiness.mode,
      missingRequirements: readiness.missingRequirements,
    });
  }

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

  const body: unknown = await request.json().catch(() => null);
  const parsed = identitySessionCreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const requestOrigin = new URL(request.url).origin;
  const safeCallbackUrl = resolveSafeCallbackUrl(
    parsed.data.callbackUrl,
    process.env.NEXT_PUBLIC_SITE_URL,
    requestOrigin,
  );
  if (!safeCallbackUrl) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "invalid_callback_url",
    });
  }

  if (readiness.mode === "thaid_rp") {
    const config = readThaiDRpConfig();
    if (!config) {
      return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
        reason: "thaid_credentials_missing",
      });
    }

    const pkce = createPkceChallenge();
    const authorizationUrl = buildThaiDAuthorizationUrl(config, pkce);
    const cookiePayload = Buffer.from(
      JSON.stringify({
        userId: user.id,
        state: pkce.state,
        nonce: pkce.nonce,
        codeVerifier: pkce.codeVerifier,
        callbackUrl: safeCallbackUrl,
        issuedAt: Date.now(),
      }),
      "utf8",
    ).toString("base64url");

    const response = apiSuccess(
      {
        mode: "thaid_rp",
        authorizationUrl,
        state: pkce.state,
        isMock: false,
      },
      201,
      { isMock: false, mode: "live" },
    );

    response.headers.set(
      "Set-Cookie",
      `${THAID_PKCE_COOKIE}=${cookiePayload}; HttpOnly; SameSite=Lax; Secure; Path=/api/v1/identity/callback; Max-Age=600`,
    );
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  // Separate eKYC vendor track requires binding the selected vendor's API adapter before live use.
  return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
    reason: "ekyc_vendor_adapter_not_bound",
    mode: readiness.mode,
  });
}
