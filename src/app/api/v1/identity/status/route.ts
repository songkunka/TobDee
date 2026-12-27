import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { createSupabaseServerClient } from "@/lib/supabase/v1";
import { evaluateIdentityVerificationReadiness } from "@/modules/identity/readiness";

export async function GET() {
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

  const { data: record } = await supabase
    .from("identity_verifications")
    .select("status, expires_at, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const expired = record?.expires_at
    ? Date.parse(String(record.expires_at)) <= Date.now()
    : false;
  const status = expired ? "expired" : String(record?.status ?? "unverified");
  const readiness = evaluateIdentityVerificationReadiness();

  const response = apiSuccess(
    {
      status,
      isVerifiedByLiveProvider: false,
      readiness,
    },
    200,
  );
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
