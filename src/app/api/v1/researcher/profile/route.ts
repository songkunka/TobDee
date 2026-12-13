import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { createSupabaseServerClient } from "@/lib/supabase/v1";
import { calculateResearcherCompletion } from "@/modules/profiles/completion";
import { researcherProfilePatchSchema } from "@/modules/profiles/schemas";

const RESEARCHER_SELECT_COLUMNS =
  "id, display_name, researcher_type, institution_name, institution_verification_status, research_categories, bio, updated_at";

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

  const { data: profile, error } = await supabase
    .from("researcher_profiles")
    .select(RESEARCHER_SELECT_COLUMNS)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess({
    profile,
    completion: calculateResearcherCompletion(profile ?? {}),
    disclaimers: {
      profileCompletionIsNotEthicsApproval: true,
      institutionVerifiedOnlyAfterEvidence: true,
    },
  });
}

export async function PATCH(request: Request) {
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
  const parsed = researcherProfilePatchSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: updated, error } = await supabase
    .from("researcher_profiles")
    .upsert(
      {
        user_id: user.id,
        ...parsed.data,
        institution_verification_status: "unverified",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    )
    .select(RESEARCHER_SELECT_COLUMNS)
    .single();

  if (error || !updated) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess({
    profile: updated,
    completion: calculateResearcherCompletion(updated),
  });
}
