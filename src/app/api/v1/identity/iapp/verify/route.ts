import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import * as supabaseV1 from "@/lib/supabase/v1";
import {
  readIappConfig,
  validateKycImageUpload,
  verifyWithIapp,
} from "@/modules/identity/iapp";
import { evaluateIdentityVerificationReadiness } from "@/modules/identity/readiness";
import { finalizeIdentityVerification } from "@/modules/identity/service";

function withNoStore(response: Response): Response {
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function POST(request: Request) {
  const readiness = evaluateIdentityVerificationReadiness();
  const iappConfig = readIappConfig();
  if (!readiness.enabled || readiness.mode !== "iapp" || !iappConfig) {
    return withNoStore(
      apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
        reason: readiness.reasonCode ?? "identity_verification_disabled",
        mode: readiness.mode,
        missingRequirements: readiness.missingRequirements,
      }),
    );
  }

  const supabase = await supabaseV1.createSupabaseServerClient();
  const admin =
    typeof supabaseV1.createSupabaseAdminClient === "function"
      ? supabaseV1.createSupabaseAdminClient()
      : null;
  if (!supabase || !admin) {
    return withNoStore(apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503));
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return withNoStore(apiError(ERROR_CODES.UNAUTHENTICATED, 401));
  }

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return withNoStore(
      apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
        reason: "invalid_multipart_body",
      }),
    );
  }

  const idCardCheck = await validateKycImageUpload(
    formData.get("idCardFront"),
    "idCardFront",
  );
  if (!idCardCheck.ok) {
    return withNoStore(
      apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
        field: "idCardFront",
        reason: idCardCheck.reason,
      }),
    );
  }

  const selfieCheck = await validateKycImageUpload(
    formData.get("selfie"),
    "selfie",
  );
  if (!selfieCheck.ok) {
    idCardCheck.image.bytes.fill(0);
    return withNoStore(
      apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
        field: "selfie",
        reason: selfieCheck.reason,
      }),
    );
  }

  try {
    const iappResult = await verifyWithIapp(iappConfig, {
      userId: user.id,
      idCardFront: idCardCheck.image,
      selfie: selfieCheck.image,
    });

    const finalized = iappResult.ok
      ? await finalizeIdentityVerification({
          userId: user.id,
          provider: "iapp",
          outcome: "verified",
          claims: iappResult.claims,
          actorRole: "user",
          adminClient: admin,
        })
      : await finalizeIdentityVerification({
          userId: user.id,
          provider: "iapp",
          outcome: "rejected",
          rejectionReason: iappResult.rejectionReason,
          actorRole: "user",
          adminClient: admin,
        });

    return withNoStore(
      apiSuccess(
        {
          status: finalized.status,
          isVerifiedByLiveProvider: finalized.isVerifiedByLiveProvider,
          provider: finalized.provider,
          verifiedAt: finalized.verifiedAt,
          expiresAt: finalized.expiresAt,
          rejectionReason: finalized.rejectionReason,
        },
        200,
        { isMock: false, mode: "live" },
      ),
    );
  } catch {
    return withNoStore(
      apiError(ERROR_CODES.INTERNAL_ERROR, 502, {
        reason: "iapp_verification_failed",
      }),
    );
  } finally {
    // Immediately scrub transient image buffers from memory (PDPA data minimization).
    idCardCheck.image.bytes.fill(0);
    selfieCheck.image.bytes.fill(0);
  }
}
