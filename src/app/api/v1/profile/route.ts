import { runtimePolicy } from '@/lib/env';
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { getProviderModes } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/v1";
import {
  calculateRespondentCompletion,
  evaluateSelfDeclaredAgeEligibility,
} from "@/modules/profiles/completion";
import { respondentProfilePatchSchema } from "@/modules/profiles/schemas";

const PROFILE_SELECT_COLUMNS =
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

  const [{ data: profile, error }, { data: identity }] = await Promise.all([
    supabase
      .from("respondent_profiles")
      .select(PROFILE_SELECT_COLUMNS)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("identity_verifications")
      .select("status, provider, verified_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const modes = getProviderModes();
  const completion = calculateRespondentCompletion(profile ?? {});
  const isKycVerified = identity?.status === "verified";
  const ageEligibility = evaluateSelfDeclaredAgeEligibility(
    profile?.birth_year,
    Boolean(profile?.age_confirmed_18_plus),
  );

  return apiSuccess(
    {
      profile,
      completion,
      kyc: {
        status: identity?.status ?? "unverified",
        provider: identity?.provider ?? null,
        verifiedAt: identity?.verified_at ?? null,
        isVerified: isKycVerified,
      },
      ageEligibility: {
        ...ageEligibility,
        ageVerificationSource: isKycVerified ? "kyc" : "self_declared",
        eligible: isKycVerified && ageEligibility.eligible,
      },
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
  if (!runtimePolicy().accountWrites) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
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

  const [{ data: existingProfile }, { data: identity }] = await Promise.all([
    supabase
      .from("respondent_profiles")
      .select("birth_year, age_confirmed_18_plus")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("identity_verifications")
      .select("status")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const isKycVerified = identity?.status === "verified";
  const { onboarding_completed, ...patchFields } = parsed.data;

  // Once KYC is verified, birth_year and age_confirmed_18_plus are locked.
  if (isKycVerified) {
    if (
      patchFields.birth_year !== undefined &&
      patchFields.birth_year !== existingProfile?.birth_year
    ) {
      return apiError(ERROR_CODES.FORBIDDEN, 403, {
        reason: "birth_year_locked_after_kyc",
      });
    }
    if (
      patchFields.age_confirmed_18_plus !== undefined &&
      patchFields.age_confirmed_18_plus !== existingProfile?.age_confirmed_18_plus
    ) {
      return apiError(ERROR_CODES.FORBIDDEN, 403, {
        reason: "age_confirmation_locked_after_kyc",
      });
    }
  }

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
    age_verification_source: isKycVerified ? "kyc" : "self_declared",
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
    .select(PROFILE_SELECT_COLUMNS)
    .single();

  if (error || !updated) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess({
    profile: updated,
    completion: calculateRespondentCompletion(updated),
  });
}
