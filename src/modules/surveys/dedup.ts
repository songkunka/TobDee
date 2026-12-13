export interface SurveyDedupPolicy {
  allowMultipleResponses: boolean;
  maxResponsesPerRespondent: number;
  responseCooldownHours: number | null;
}

export interface ExistingResponseSummary {
  surveyId: string;
  surveyVersionId: string;
  attemptNumber: number;
  submittedAt: string | null;
  status: string;
}

export interface DedupEvaluationResult {
  allowed: boolean;
  nextAttemptNumber: number;
  reason?:
    | "duplicate_single_survey_response"
    | "max_responses_reached"
    | "cooldown_not_elapsed";
}

/**
 * Evaluates logical-survey deduplication (Architecture v2 Refinement 6.1).
 * Checks across ALL versions of the same logical `survey_id`, not just `survey_version_id`.
 */
export function evaluateLogicalSurveyDedup(
  policy: SurveyDedupPolicy,
  existingResponsesForSurvey: readonly ExistingResponseSummary[],
  now = new Date(),
): DedupEvaluationResult {
  const active = existingResponsesForSurvey.filter(
    (r) => r.status !== "EXPIRED" && r.status !== "WITHDRAWN",
  );

  if (!policy.allowMultipleResponses) {
    if (active.length > 0) {
      return {
        allowed: false,
        nextAttemptNumber: 1,
        reason: "duplicate_single_survey_response",
      };
    }
    return { allowed: true, nextAttemptNumber: 1 };
  }

  if (active.length >= policy.maxResponsesPerRespondent) {
    return {
      allowed: false,
      nextAttemptNumber: active.length + 1,
      reason: "max_responses_reached",
    };
  }

  if (policy.responseCooldownHours && policy.responseCooldownHours > 0 && active.length > 0) {
    const latestSubmittedMs = active
      .map((r) => (r.submittedAt ? Date.parse(r.submittedAt) : 0))
      .reduce((max, ms) => (ms > max ? ms : max), 0);

    if (latestSubmittedMs > 0) {
      const elapsedHours = (now.getTime() - latestSubmittedMs) / (1000 * 60 * 60);
      if (elapsedHours < policy.responseCooldownHours) {
        return {
          allowed: false,
          nextAttemptNumber: active.length + 1,
          reason: "cooldown_not_elapsed",
        };
      }
    }
  }

  const maxAttempt = active.reduce(
    (max, r) => (r.attemptNumber > max ? r.attemptNumber : max),
    0,
  );
  return { allowed: true, nextAttemptNumber: maxAttempt + 1 };
}
