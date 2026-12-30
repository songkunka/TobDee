import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { resolveSafeCallbackUrl } from "@/lib/security/hardening";
import { createSupabaseServerClient } from "@/lib/supabase/v1";
import { createPkceChallenge } from "@/modules/identity/data-minimization";
import { createDiditSession, readDiditConfig } from "@/modules/identity/didit";
import { readIappConfig } from "@/modules/identity/iapp";
import { evaluateIdentityVerificationReadiness } from "@/modules/identity/readiness";
import { recordPendingIdentitySession } from "@/modules/identity/service";
import {
  buildThaiDAuthorizationUrl,
  readThaiDRpConfig,
} from "@/modules/identity/thaid-rp";
import { identitySessionCreateSchema } from "@/modules/profiles/schemas";

const THAID_PKCE_COOKIE = "tobdee_thaid_pkce";

function appendKycReturnParam(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  if (!parsed.searchParams.has("kyc_return")) {
    parsed.searchParams.set("kyc_return", "1");
  }
  return parsed.toString();
}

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

  if (readiness.mode === "didit") {
    const config = readDiditConfig();
    if (!config) {
      return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
        reason: "didit_credentials_missing",
      });
    }

    try {
      const returnUrl = appendKycReturnParam(safeCallbackUrl);
      const session = await createDiditSession(config, {
        userId: user.id,
        callbackUrl: returnUrl,
      });

      const recordResult = await recordPendingIdentitySession({
        userId: user.id,
        provider: "didit",
        sessionId: session.sessionId,
      }).catch(() => ({ alreadyVerified: false }));

      const response = apiSuccess(
        {
          mode: "didit" as const,
          flowType: "hosted" as const,
          sessionId: session.sessionId,
          authorizationUrl: session.verificationUrl,
          alreadyVerified: recordResult.alreadyVerified,
          isMock: false as const,
        },
        201,
        { isMock: false, mode: "live" },
      );
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    } catch {
      const failed = apiError(ERROR_CODES.INTERNAL_ERROR, 502, {
        reason: "didit_session_creation_failed",
      });
      failed.headers.set("Cache-Control", "private, no-store");
      return failed;
    }
  }

  if (readiness.mode === "iapp") {
    const config = readIappConfig();
    if (!config) {
      return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
        reason: "iapp_credentials_missing",
      });
    }

    const response = apiSuccess(
      {
        mode: "iapp" as const,
        flowType: "embedded" as const,
        uploadEndpoint: "/api/v1/identity/iapp/verify",
        isMock: false as const,
      },
      201,
      { isMock: false, mode: "live" },
    );
    response.headers.set("Cache-Control", "private, no-store");
    return response;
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
        mode: "thaid_rp" as const,
        flowType: "hosted" as const,
        authorizationUrl,
        state: pkce.state,
        isMock: false as const,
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

  // Separate legacy eKYC vendor track requires binding the selected vendor's API adapter before live use.
  return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
    reason: "ekyc_vendor_adapter_not_bound",
    mode: readiness.mode,
  });
}
