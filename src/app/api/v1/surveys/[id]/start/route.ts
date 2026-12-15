import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { evaluateSelfDeclaredAgeEligibility } from "@/modules/profiles/completion";
import { evaluateLogicalSurveyDedup } from "@/modules/surveys/dedup";

const startSchema = z
  .object({
    quota_id: z.string().uuid(),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: surveyId } = await context.params;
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
  const parsed = startSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const [{ data: profile }, { data: identity }] = await Promise.all([
    supabase
      .from("respondent_profiles")
      .select("pseudonym_id, birth_year, age_confirmed_18_plus")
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

  if (!profile?.pseudonym_id) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 422, {
      reason: "profile_required",
    });
  }

  // Age 18+ eligibility must be backed by KYC verification, not an editable DOB alone.
  if (identity?.status !== "verified") {
    return apiError(ERROR_CODES.FORBIDDEN, 403, {
      reason: "kyc_verification_required",
      minimumAge: 18,
    });
  }

  const ageCheck = evaluateSelfDeclaredAgeEligibility(
    profile.birth_year as number | null,
    Boolean(profile.age_confirmed_18_plus),
  );
  if (!ageCheck.eligible) {
    return apiError(ERROR_CODES.AGE_BELOW_MINIMUM, 422, {
      minimumAge: ageCheck.minimumAge,
      ageVerificationSource: "kyc",
    });
  }

  const { data: survey } = await adminClient
    .from("surveys")
    .select(
      "id, project_id, allow_multiple_responses, max_responses_per_respondent, response_cooldown_hours",
    )
    .eq("id", surveyId)
    .maybeSingle();

  if (!survey) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: project } = await adminClient
    .from("research_projects")
    .select("status, owner_id")
    .eq("id", survey.project_id)
    .maybeSingle();

  if (!project || project.status !== "PUBLISHED") {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "survey_not_published",
    });
  }

  // Prevent creators from responding to and earning rewards from their own surveys.
  if (project.owner_id === user.id) {
    return apiError(ERROR_CODES.FORBIDDEN, 403, {
      reason: "cannot_respond_to_own_survey",
    });
  }

  const { data: version } = await adminClient
    .from("survey_versions")
    .select("id, consent_version, consent_content_snapshot, reward_satang_snapshot")
    .eq("survey_id", surveyId)
    .eq("status", "PUBLISHED")
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!version) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  // Release expired quota reservations before reserving a new slot.
  await adminClient.rpc("release_expired_quota_reservations");

  const { data: existingResponses } = await adminClient
    .from("survey_responses")
    .select("survey_id, survey_version_id, attempt_number, submitted_at, status")
    .eq("survey_id", surveyId)
    .eq("pseudonym_id", profile.pseudonym_id);

  const dedup = evaluateLogicalSurveyDedup(
    {
      allowMultipleResponses: Boolean(survey.allow_multiple_responses),
      maxResponsesPerRespondent: Number(survey.max_responses_per_respondent ?? 1),
      responseCooldownHours:
        survey.response_cooldown_hours !== null
          ? Number(survey.response_cooldown_hours)
          : null,
    },
    (existingResponses ?? []).map((r) => ({
      surveyId: r.survey_id as string,
      surveyVersionId: r.survey_version_id as string,
      attemptNumber: Number(r.attempt_number),
      submittedAt: (r.submitted_at as string | null) ?? null,
      status: r.status as string,
    })),
  );

  if (!dedup.allowed) {
    return apiError(ERROR_CODES.DUPLICATE_RESPONSE, 409, {
      reason: dedup.reason,
    });
  }

  const { data: responseId, error: rpcError } = await adminClient.rpc(
    "reserve_quota_slot",
    {
      p_survey_id: surveyId,
      p_survey_version_id: version.id,
      p_quota_id: parsed.data.quota_id,
      p_pseudonym_id: profile.pseudonym_id,
      p_attempt_number: dedup.nextAttemptNumber,
    },
  );

  if (rpcError || !responseId) {
    const msg = rpcError?.message ?? "";
    if (msg.includes("ERR_QUOTA_FULL")) {
      return apiError(ERROR_CODES.QUOTA_FULL, 409);
    }
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess(
    {
      responseId,
      surveyVersionId: version.id,
      consentVersion: version.consent_version,
      consentContentSnapshot: version.consent_content_snapshot,
      rewardSatang: version.reward_satang_snapshot,
      attemptNumber: dedup.nextAttemptNumber,
    },
    201,
    { isMock: true, mode: "sandbox" },
  );
}
