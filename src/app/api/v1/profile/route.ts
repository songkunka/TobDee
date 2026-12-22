import { runtimePolicy } from "@/lib/env";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { getProviderModes } from "@/lib/supabase/env";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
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

function asIsoTimestamp(raw: unknown): string | null {
  return typeof raw === "string" && !Number.isNaN(Date.parse(raw)) ? raw : null;
}

function asIsoDate(raw: unknown): string | null {
  return typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

function pickLatestIso(...candidates: Array<string | null | undefined>): string | null {
  let latest: string | null = null;
  let latestMs = -Infinity;
  for (const candidate of candidates) {
    if (!candidate) continue;
    const ms = Date.parse(candidate);
    if (!Number.isNaN(ms) && ms > latestMs) {
      latestMs = ms;
      latest = candidate;
    }
  }
  return latest;
}

/**
 * Reads profile metadata prioritizing server-controlled `app_metadata`
 * (immutable by clients via PUT /auth/v1/user) over legacy `user_metadata`.
 * For the 24-hour cooldown timestamp, picks the most recent valid timestamp
 * across server DB, app_metadata, and legacy user_metadata so clients can never
 * wipe user_metadata to bypass cooldown.
 */
function readTrustedProfileMetadata(
  appMetadata: unknown,
  userMetadata: unknown,
  dbMatchingUpdatedAt?: string | null,
): {
  birth_date: string | null;
  matching: MatchingMetadata;
  matching_profile_updated_at: string | null;
} {
  const appMeta =
    appMetadata && typeof appMetadata === "object"
      ? (appMetadata as Record<string, unknown>)
      : {};
  const userMeta =
    userMetadata && typeof userMetadata === "object"
      ? (userMetadata as Record<string, unknown>)
      : {};

  const birth_date =
    asIsoDate(appMeta.birth_date) ?? asIsoDate(userMeta.birth_date);

  const appMatching =
    appMeta.matching_profile && typeof appMeta.matching_profile === "object"
      ? (appMeta.matching_profile as Record<string, unknown>)
      : {};
  const userMatching =
    userMeta.matching_profile && typeof userMeta.matching_profile === "object"
      ? (userMeta.matching_profile as Record<string, unknown>)
      : {};

  const matching: MatchingMetadata = {
    marital_status:
      typeof appMatching.marital_status === "string"
        ? appMatching.marital_status
        : typeof userMatching.marital_status === "string"
          ? userMatching.marital_status
          : null,
    residence_type:
      typeof appMatching.residence_type === "string"
        ? appMatching.residence_type
        : typeof userMatching.residence_type === "string"
          ? userMatching.residence_type
          : null,
    household_size:
      typeof appMatching.household_size === "string"
        ? appMatching.household_size
        : typeof userMatching.household_size === "string"
          ? userMatching.household_size
          : null,
  };

  const matching_profile_updated_at = pickLatestIso(
    dbMatchingUpdatedAt ?? null,
    asIsoTimestamp(appMeta.matching_profile_updated_at),
    asIsoTimestamp(userMeta.matching_profile_updated_at),
  );

  return { birth_date, matching, matching_profile_updated_at };
}

async function checkIsKycVerified(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  userId: string,
): Promise<{
  isVerified: boolean;
  status: string;
  provider: string | null;
  verifiedAt: string | null;
}> {
  const { data: identity } = await supabase
    .from("identity_verifications")
    .select("status, provider, verified_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (identity?.status === "verified") {
    return {
      isVerified: true,
      status: "verified",
      provider: (identity.provider as string | null) ?? null,
      verifiedAt: (identity.verified_at as string | null) ?? null,
    };
  }

  if (adminClient) {
    const { data: vaultIdentity } = await adminClient
      .schema("identity_vault")
      .from("user_identities")
      .select("legal_verification_status, verified_at")
      .eq("user_id", userId)
      .maybeSingle()
      .then((res) => res, () => ({ data: null }));

    const vaultStatus = (
      vaultIdentity as { legal_verification_status?: string; verified_at?: string | null } | null
    )?.legal_verification_status;
    if (vaultStatus === "verified" || vaultStatus === "mock_verified") {
      return {
        isVerified: true,
        status: vaultStatus,
        provider: vaultStatus === "mock_verified" ? "sandbox" : "kyc",
        verifiedAt:
          (vaultIdentity as { verified_at?: string | null } | null)?.verified_at ?? null,
      };
    }
  }

  return {
    isVerified: false,
    status: (identity?.status as string | undefined) ?? "unverified",
    provider: (identity?.provider as string | null) ?? null,
    verifiedAt: (identity?.verified_at as string | null) ?? null,
  };
}

async function readDbMatchingUpdatedAt(
  adminClient: ReturnType<typeof createSupabaseAdminClient>,
  userId: string,
): Promise<string | null> {
  if (!adminClient) return null;
  const { data } = await adminClient
    .from("respondent_profiles")
    .select("matching_profile_updated_at")
    .eq("user_id", userId)
    .maybeSingle()
    .then((res) => res, () => ({ data: null }));
  return asIsoTimestamp(
    (data as { matching_profile_updated_at?: unknown } | null)
      ?.matching_profile_updated_at,
  );
}

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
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

  const [{ data: profile, error }, kycInfo, dbUpdatedAt] = await Promise.all([
    supabase
      .from("respondent_profiles")
      .select(PROFILE_SELECT_COLUMNS)
      .eq("user_id", user.id)
      .maybeSingle(),
    checkIsKycVerified(supabase, adminClient, user.id),
    readDbMatchingUpdatedAt(adminClient, user.id),
  ]);

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const modes = getProviderModes();
  const completion = calculateRespondentCompletion(profile ?? {});
  const ageEligibility = evaluateSelfDeclaredAgeEligibility(
    profile?.birth_year,
    Boolean(profile?.age_confirmed_18_plus),
  );
  const meta = readTrustedProfileMetadata(
    user.app_metadata,
    user.user_metadata,
    dbUpdatedAt,
  );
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
        status: kycInfo.status,
        provider: kycInfo.provider,
        verifiedAt: kycInfo.verifiedAt,
        isVerified: kycInfo.isVerified,
      },
      ageEligibility: {
        ...ageEligibility,
        ageVerificationSource: kycInfo.isVerified ? "provider_kyc" : "self_declared",
        eligible: kycInfo.isVerified && ageEligibility.eligible,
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
  const adminClient = createSupabaseAdminClient();
  if (!supabase || !adminClient) {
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

  const [{ data: existingProfile }, kycInfo, dbUpdatedAt] = await Promise.all([
    adminClient
      .from("respondent_profiles")
      .select("birth_year, age_confirmed_18_plus")
      .eq("user_id", user.id)
      .maybeSingle(),
    checkIsKycVerified(supabase, adminClient, user.id),
    readDbMatchingUpdatedAt(adminClient, user.id),
  ]);

  const currentMeta = readTrustedProfileMetadata(
    user.app_metadata,
    user.user_metadata,
    dbUpdatedAt,
  );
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

  const isKycVerified = kycInfo.isVerified;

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
  const nextMatching: MatchingMetadata = { ...currentMeta.matching };
  if (marital_status !== undefined) nextMatching.marital_status = marital_status;
  if (residence_type !== undefined) nextMatching.residence_type = residence_type;
  if (household_size !== undefined) nextMatching.household_size = household_size;

  // Stamp server-controlled app_metadata FIRST so concurrent requests cannot race
  // and Bearer-authenticated clients always persist the 24h cooldown reliably.
  const existingAppMeta =
    user.app_metadata && typeof user.app_metadata === "object"
      ? (user.app_metadata as Record<string, unknown>)
      : {};
  const nextAppMeta: Record<string, unknown> = {
    ...existingAppMeta,
    matching_profile: nextMatching,
  };
  if (birth_date !== undefined) {
    nextAppMeta.birth_date = birth_date;
  }
  if (touchesMatchingData) {
    nextAppMeta.matching_profile_updated_at = nowIso;
  }

  const { error: metaError } = await adminClient.auth.admin.updateUserById(
    user.id,
    { app_metadata: nextAppMeta },
  );
  if (metaError) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const upsertPayload: Record<string, unknown> = {
    user_id: user.id,
    ...patchFields,
    age_verification_source: isKycVerified ? "provider_kyc" : "self_declared",
    profile_source: isKycVerified ? "verified" : "self_reported",
    updated_at: nowIso,
  };

  if (onboarding_completed === true) {
    upsertPayload.onboarding_completed_at = nowIso;
    upsertPayload.onboarding_step = "complete";
  }

  const { data: updated, error } = await adminClient
    .from("respondent_profiles")
    .upsert(upsertPayload, { onConflict: "user_id" })
    .select(PROFILE_SELECT_COLUMNS)
    .single();

  if (error || !updated) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  // Best-effort sync of new server-side columns on respondent_profiles (when P0 SQL migration is applied).
  const extendedDbPatch: Record<string, unknown> = {};
  if (touchesMatchingData) extendedDbPatch.matching_profile_updated_at = nowIso;
  if (birth_date !== undefined) extendedDbPatch.birth_date = birth_date;
  if (marital_status !== undefined) extendedDbPatch.marital_status = marital_status;
  if (residence_type !== undefined) extendedDbPatch.residence_type = residence_type;
  if (household_size !== undefined) extendedDbPatch.household_size = household_size;

  if (Object.keys(extendedDbPatch).length > 0) {
    await adminClient
      .from("respondent_profiles")
      .update(extendedDbPatch)
      .eq("user_id", user.id)
      .then(() => null, () => null);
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
