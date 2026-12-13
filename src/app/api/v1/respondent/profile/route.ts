import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { getProviderModes } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/v1";
import {
  calculateRespondentCompletion,
  evaluateSelfDeclaredAgeEligibility,
} from "@/modules/profiles/completion";
import { respondentProfilePatchSchema } from "@/modules/profiles/schemas";

const RESPONDENT_SELECT_COLUMNS =
  "id, pseudonym_id, display_alias, onboarding_step, onboarding_completed_at, birth_year, age_confirmed_18_plus, age_verification_source, gender, region, province, education_level, occupations, income_range, interests, profile_source, updated_at";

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
    .from("respondent_profiles")
    .select(RESPONDENT_SELECT_COLUMNS)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const modes = getProviderModes();
  const completion = calculateRespondentCompletion(profile ?? {});
  const ageEligibility = evaluateSelfDeclaredAgeEligibility(
    profile?.birth_year,
    Boolean(profile?.age_confirmed_18_plus),
  );

  return apiSuccess(
    {
      profile,
      completion,
      ageEligibility,
      privacy: {
        isPrivateByDefault: true,
        legalIdentitySharedWithResearchers: false,
      },
    },
    200,
    { isMock: modes.identity === "mock" },
  );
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
  const parsed = respondentProfilePatchSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { onboarding_completed, ...patchFields } = parsed.data;

  // Enforce 18+ self-declared rule if birth_year and confirmation are provided.
  if (
    patchFields.birth_year !== undefined &&
    patchFields.birth_year !== null &&
    patchFields.age_confirmed_18_plus === true
  ) {
    const check = evaluateSelfDeclaredAgeEligibility(
      patchFields.birth_year,
      true,
    );
    if (!check.eligible) {
      return apiError(ERROR_CODES.AGE_BELOW_MINIMUM, 422, {
        minimumAge: check.minimumAge,
      });
    }
  }

  const upsertPayload: Record<string, unknown> = {
    user_id: user.id,
    ...patchFields,
    age_verification_source: "self_declared",
    profile_source: "self_reported",
    updated_at: new Date().toISOString(),
  };

  if (onboarding_completed === true) {
    upsertPayload.onboarding_completed_at = new Date().toISOString();
    upsertPayload.onboarding_step = "complete";
  }

  const { data: updated, error } = await supabase
    .from("respondent_profiles")
    .upsert(upsertPayload, { onConflict: "user_id" })
    .select(RESPONDENT_SELECT_COLUMNS)
    .single();

  if (error || !updated) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const modes = getProviderModes();
  return apiSuccess(
    {
      profile: updated,
      completion: calculateRespondentCompletion(updated),
      ageEligibility: evaluateSelfDeclaredAgeEligibility(
        updated.birth_year,
        Boolean(updated.age_confirmed_18_plus),
      ),
    },
    200,
    { isMock: modes.identity === "mock" },
  );
}
