import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import type { AppRole } from "@/lib/security/rbac";
import { getProviderModes } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/v1";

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

  const { data: roleRows, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);

  if (roleError) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const roles = (roleRows ?? []).map((row) => row.role as AppRole);
  const modes = getProviderModes();

  return apiSuccess(
    {
      user: {
        id: user.id,
        emailConfirmed: Boolean(user.email_confirmed_at),
      },
      roles,
      verification: {
        contactVerified: Boolean(user.email_confirmed_at || user.phone_confirmed_at),
        identityStatus: "unverified",
        ageVerificationSource: "self_declared",
        isMock: modes.identity === "mock",
      },
    },
    200,
    { isMock: modes.identity === "mock" },
  );
}
