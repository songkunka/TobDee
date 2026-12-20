import { runtimePolicy } from '@/lib/env';
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { createSupabaseServerClient } from "@/lib/supabase/v1";
import { identitySessionCreateSchema } from "@/modules/profiles/schemas";
import { createProviders } from "@/providers";

export async function POST(request: Request) {
  if (!runtimePolicy().sandboxWrites) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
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

  const { identity } = createProviders();
  const session = await identity.createSession({
    userId: user.id,
    callbackUrl: parsed.data.callbackUrl,
  });

  return apiSuccess(
    {
      ...session,
      ageVerificationSource: "self_declared",
      isAgeVerifiedByKyc: false,
      note: "mock_sandbox_only_no_real_id_stored",
    },
    201,
    { isMock: session.isMock },
  );
}
