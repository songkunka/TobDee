import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { DEFAULT_SYSTEM_CONFIGS } from "@/modules/config/pricing";
import { computeQualityReviewEndsAt } from "@/modules/quality/lifecycle";

const submitResponseSchema = z
  .object({
    consent_accepted: z.literal(true),
    consent_version: z.string().trim().min(1).max(30),
    answers: z
      .array(
        z.object({
          question_id: z.string().uuid(),
          answer_json: z.unknown(),
        }),
      )
      .min(1),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: responseId } = await context.params;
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
  const parsed = submitResponseSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: profile } = await supabase
    .from("respondent_profiles")
    .select("pseudonym_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!profile?.pseudonym_id) {
    return apiError(ERROR_CODES.FORBIDDEN, 403);
  }

  const { data: response } = await adminClient
    .from("survey_responses")
    .select("id, survey_version_id, quota_id, pseudonym_id, status, started_at, reservation_expires_at")
    .eq("id", responseId)
    .eq("pseudonym_id", profile.pseudonym_id)
    .maybeSingle();

  if (!response) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }
  if (response.status !== "STARTED") {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "response_not_in_started_state",
      status: response.status,
    });
  }
  if (Date.parse(response.reservation_expires_at as string) < Date.now()) {
    await adminClient.rpc("release_expired_quota_reservations");
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "reservation_expired",
    });
  }

  const nowIso = new Date().toISOString();
  const durationSeconds = Math.max(
    0,
    Math.floor((Date.parse(nowIso) - Date.parse(response.started_at as string)) / 1000),
  );

  const { data: reviewWindowConfig } = await adminClient
    .from("system_configs")
    .select("value_json")
    .eq("key", "quality_review_window_hours")
    .maybeSingle();

  const reviewWindowHours =
    Number(reviewWindowConfig?.value_json) ||
    DEFAULT_SYSTEM_CONFIGS.quality_review_window_hours;

  const qualityReviewEndsAt = computeQualityReviewEndsAt(nowIso, reviewWindowHours);

  await adminClient.from("participant_consents").insert({
    survey_version_id: response.survey_version_id,
    pseudonym_id: profile.pseudonym_id,
    consent_version: parsed.data.consent_version,
    accepted_at: nowIso,
  });

  const { error: ansErr } = await adminClient.from("response_answers").insert(
    parsed.data.answers.map((a) => ({
      response_id: responseId,
      question_id: a.question_id,
      answer_json: a.answer_json,
    })),
  );

  if (ansErr) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  await adminClient
    .from("survey_responses")
    .update({
      status: "PENDING_REVIEW",
      submitted_at: nowIso,
      duration_seconds: durationSeconds,
      quality_review_ends_at: qualityReviewEndsAt,
      updated_at: nowIso,
    })
    .eq("id", responseId);

  return apiSuccess({
    responseId,
    status: "PENDING_REVIEW",
    submittedAt: nowIso,
    qualityReviewEndsAt,
  });
}
