import { runtimePolicy } from "@/lib/env";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { getProviderModes } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/v1";
import { decline } from "@/modules/profiles/answers";
import {
  calculateRespondentCompletion,
  evaluateBirthDateEligibility,
  evaluateMatchingProfileCooldown,
  evaluateSelfDeclaredAgeEligibility,
} from "@/modules/profiles/completion";
import { regionForProvince } from "@/modules/profiles/options";
import { respondentProfilePatchSchema } from "@/modules/profiles/schemas";

const PROFILE_SELECT_COLUMNS =
  "id, pseudonym_id, display_alias, onboarding_step, onboarding_completed_at, birth_year, age_confirmed_18_plus, age_verification_source, gender, region, province, education_level, occupations, income_range, interests, profile_source, updated_at";

interface MatchingMetadata {
  marital_status: string | null;
  residence_type: string | null;
  household_size: string | null;
}

function readUserProfileMetadata(userMetadata: unknown): {
  birth_date: string | null;
  matching: MatchingMetadata;
  matching_profile_updated_at: string | null;
} {
  const meta =
    userMetadata && typeof userMetadata === "object"
      ? (userMetadata as Record<string, unknown>)
      : {};
  const rawDob = meta.birth_date;
  const birth_date =
    typeof rawDob === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rawDob)
      ? rawDob
      : null;

  const rawMatching =
    meta.matching_profile && typeof meta.matching_profile === "object"
      ? (meta.matching_profile as Record<string, unknown>)
      : {};

  const rawUpdatedAt = meta.matching_profile_updated_at;
  const matching_profile_updated_at =
    typeof rawUpdatedAt === "string" && !Number.isNaN(Date.parse(rawUpdatedAt))
      ? rawUpdatedAt
      : null;

  return {
    birth_date,
    matching: {
      marital_status:
        typeof rawMatching.marital_status === "string"
          ? rawMatching.marital_status
          : null,
      residence_type:
        typeof rawMatching.residence_type === "string"
          ? rawMatching.residence_type
          : null,
      household_size:
        typeof rawMatching.household_size === "string"
          ? rawMatching.household_size
          : null,
    },
    matching_profile_updated_at,
  };
}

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
  const meta = readUserProfileMetadata(user.user_metadata);
  const cooldown = evaluateMatchingProfileCooldown(
    meta.matching_profile_updated_at,
  );

  const enrichedProfile = profile
    ? {
        ...profile,
        birth_date: meta.birth_date,
        ...meta.matching,
      }
    : null;

  return apiSuccess(
    {
      profile: enrichedProfile,
      accountBirthDate: meta.birth_date,
      completion,
      cooldown,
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
  if (!runtimePolicy().accountWrites) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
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
  const parsed = respondentProfilePatchSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const currentMeta = readUserProfileMetadata(user.user_metadata);
  const {
    onboarding_completed,
    birth_date,
    marital_status,
    residence_type,
    household_size,
    ...patchFields
  } = parsed.data;

  // Enforce 24-hour cooldown on changing demographic matching attributes to prevent survey farming.
  const touchesMatchingData =
    birth_date !== undefined ||
    marital_status !== undefined ||
    residence_type !== undefined ||
    household_size !== undefined ||
    patchFields.birth_year !== undefined ||
    patchFields.age_confirmed_18_plus !== undefined ||
    patchFields.gender !== undefined ||
    patchFields.region !== undefined ||
    patchFields.province !== undefined ||
    patchFields.education_level !== undefined ||
    patchFields.occupations !== undefined ||
    patchFields.income_range !== undefined ||
    patchFields.interests !== undefined;

  if (touchesMatchingData) {
    const cooldown = evaluateMatchingProfileCooldown(
      currentMeta.matching_profile_updated_at,
    );
    if (cooldown.locked) {
      return apiError(ERROR_CODES.RATE_LIMITED, 429, {
        reason: "matching_profile_cooldown_24h",
        nextAllowedAt: cooldown.nextAllowedAt,
        remainingMs: cooldown.remainingMs,
        remainingLabel: cooldown.remainingLabel,
        nextAllowedLabel: cooldown.nextAllowedLabel,
      });
    }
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

  // Once KYC is verified, birth date / birth year and age confirmation are locked.
  if (isKycVerified) {
    if (
      (birth_date !== undefined && birth_date !== currentMeta.birth_date) ||
      (patchFields.birth_year !== undefined &&
        patchFields.birth_year !== existingProfile?.birth_year)
    ) {
      return apiError(ERROR_CODES.FORBIDDEN, 403, {
        reason: "birth_year_locked_after_kyc",
      });
    }
    if (
      patchFields.age_confirmed_18_plus !== undefined &&
      patchFields.age_confirmed_18_plus !==
        existingProfile?.age_confirmed_18_plus
    ) {
      return apiError(ERROR_CODES.FORBIDDEN, 403, {
        reason: "age_confirmation_locked_after_kyc",
      });
    }
  }

  // Validate full birth_date when provided and derive birth_year automatically.
  if (birth_date !== undefined && birth_date !== null) {
    const dobCheck = evaluateBirthDateEligibility(birth_date);
    if (!dobCheck.valid) {
      return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
        reason: "invalid_birth_date",
      });
    }
    if (!dobCheck.eligible) {
      return apiError(ERROR_CODES.AGE_BELOW_MINIMUM, 422, {
        minimumAge: dobCheck.minimumAge,
      });
    }
    patchFields.birth_year = dobCheck.birthYear;
    patchFields.age_confirmed_18_plus = true;
  } else if (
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

  // Automatically derive region from the selected province so respondents never have to answer twice.
  if (patchFields.province !== undefined && patchFields.region === undefined) {
    if (patchFields.province === null) {
      patchFields.region = null;
    } else if (patchFields.province === decline.value) {
      patchFields.region = decline.value;
    } else {
      const derived = regionForProvince(patchFields.province);
      if (derived) patchFields.region = derived;
    }
  }

  const nowIso = new Date().toISOString();
  const upsertPayload: Record<string, unknown> = {
    user_id: user.id,
    ...patchFields,
    age_verification_source: isKycVerified ? "kyc" : "self_declared",
    profile_source: "self_reported",
    updated_at: nowIso,
  };

  if (onboarding_completed === true) {
    upsertPayload.onboarding_completed_at = nowIso;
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

  // Persist exact birth_date, extended matching attributes, and 24-hour cooldown timestamp.
  const metaUpdates: Record<string, unknown> = {};
  const nextMatching: MatchingMetadata = { ...currentMeta.matching };
  let shouldUpdateMeta = false;

  if (birth_date !== undefined) {
    metaUpdates.birth_date = birth_date;
    shouldUpdateMeta = true;
  }
  if (marital_status !== undefined) {
    nextMatching.marital_status = marital_status;
    shouldUpdateMeta = true;
  }
  if (residence_type !== undefined) {
    nextMatching.residence_type = residence_type;
    shouldUpdateMeta = true;
  }
  if (household_size !== undefined) {
    nextMatching.household_size = household_size;
    shouldUpdateMeta = true;
  }
  if (touchesMatchingData) {
    metaUpdates.matching_profile_updated_at = nowIso;
    shouldUpdateMeta = true;
  }

  if (shouldUpdateMeta) {
    metaUpdates.matching_profile = nextMatching;
    await supabase.auth.updateUser({ data: metaUpdates }).catch(() => null);
  }

  const nextUpdatedAt = touchesMatchingData
    ? nowIso
    : currentMeta.matching_profile_updated_at;

  return apiSuccess({
    profile: {
      ...updated,
      birth_date: birth_date !== undefined ? birth_date : currentMeta.birth_date,
      ...nextMatching,
    },
    completion: calculateRespondentCompletion(updated),
    cooldown: evaluateMatchingProfileCooldown(nextUpdatedAt),
  });
}
