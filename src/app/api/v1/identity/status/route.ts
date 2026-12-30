import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { createSupabaseServerClient } from "@/lib/supabase/v1";
import { evaluateIdentityVerificationReadiness } from "@/modules/identity/readiness";
import {
  getUserIdentitySummary,
  syncDiditVerificationSession,
} from "@/modules/identity/service";

export async function GET(request: Request) {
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

  const readiness = evaluateIdentityVerificationReadiness();
  const url = new URL(request.url);
  const syncParam = url.searchParams.get("sync")?.trim().toLowerCase();
  const shouldSync = syncParam === "1" || syncParam === "true";
  const requestedSessionId =
    url.searchParams.get("sessionId")?.trim() ||
    url.searchParams.get("verificationSessionId")?.trim() ||
    null;

  let summary;
  if (shouldSync && readiness.enabled && readiness.mode === "didit") {
    try {
      summary = await syncDiditVerificationSession(user.id, {
        sessionId: requestedSessionId,
        supabase,
      });
    } catch {
      summary = await getUserIdentitySummary(user.id, { supabase });
    }
  } else {
    summary = await getUserIdentitySummary(user.id, { supabase });
  }

  const response = apiSuccess(
    {
      status: summary.status,
      isVerifiedByLiveProvider: summary.isVerifiedByLiveProvider,
      provider: summary.provider,
      verifiedAt: summary.verifiedAt,
      expiresAt: summary.expiresAt,
      rejectionReason: summary.rejectionReason,
      pendingSessionId: summary.pendingSessionId,
      readiness,
    },
    200,
  );
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
