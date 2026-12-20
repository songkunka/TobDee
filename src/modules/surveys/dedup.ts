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
  reason?: "duplicate_single_survey_response";
}

/**
 * Evaluates logical-survey deduplication (Architecture v2 Refinement 6.1).
 * Checks across ALL versions of the same logical `survey_id`, not just `survey_version_id`.
 */
export function evaluateLogicalSurveyDedup(
  _policy: SurveyDedupPolicy,
  existingResponsesForSurvey: readonly ExistingResponseSummary[],
): DedupEvaluationResult {
  // Legacy policy flags cannot reopen the one-person flow. Resume via sandbox_response only.
  if (existingResponsesForSurvey.length) {
    return { allowed: false, nextAttemptNumber: 1, reason: 'duplicate_single_survey_response' };
  }
  return { allowed: true, nextAttemptNumber: 1 };
}
