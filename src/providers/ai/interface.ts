import { z } from "zod";
import { stripDirectIdentifiers } from "@/lib/security/pii";

export const questionInputSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    "short_text",
    "long_text",
    "single_choice",
    "multiple_choice",
    "rating",
    "number",
    "date",
    "yes_no",
  ]),
  text: z.string().min(1),
  options: z.array(z.string()).optional(),
});

export const sanitizedSurveyInputSchema = z.object({
  surveyVersionId: z.string().min(1),
  objective: z.string().min(1),
  category: z.string().min(1),
  questions: z.array(questionInputSchema).min(1),
});

export type SanitizedSurveyInput = z.infer<typeof sanitizedSurveyInputSchema>;

export const questionnaireFindingSchema = z.object({
  findingId: z.string().min(1),
  questionId: z.string().nullable(),
  category: z.enum([
    "leading_question",
    "double_barreled",
    "ambiguous_wording",
    "double_negative",
    "duplicate_question",
    "inconsistent_choices",
    "missing_options",
    "unclear_timeframe",
    "readability",
    "objective_alignment",
  ]),
  severity: z.enum(["info", "warning", "high"]),
  explanation: z.string().min(1),
  suggestedRewrite: z.string().nullable(),
});

export const questionnaireReviewOutputSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  promptVersion: z.string().min(1),
  isMock: z.boolean(),
  findings: z.array(questionnaireFindingSchema),
  isAutoApplied: z.literal(false),
});

export type QuestionnaireReviewOutput = z.infer<
  typeof questionnaireReviewOutputSchema
>;

export const ethicsScreeningOutputSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  promptVersion: z.string().min(1),
  isMock: z.boolean(),
  riskLevel: z.enum(["low", "medium", "high", "critical"]),
  riskReasons: z.array(z.string()),
  recommendedActions: z.array(z.string()),
  requiresHumanReview: z.boolean(),
  /**
   * Hard invariants enforced by Architecture v2:
   * AI screening is strictly advisory and can NEVER approve ethics or decide EC/IRB requirements.
   */
  isEthicsApproval: z.literal(false),
  canDecideEthics: z.literal(false),
});

export type EthicsScreeningOutput = z.infer<typeof ethicsScreeningOutputSchema>;

/**
 * Strips any accidental PII keys before validating input sent to an AIProvider.
 */
export function sanitizeSurveyForAI(rawInput: unknown): SanitizedSurveyInput {
  const stripped = stripDirectIdentifiers(rawInput);
  return sanitizedSurveyInputSchema.parse(stripped);
}

export interface AIProvider {
  readonly providerName: string;
  readonly modelName: string;
  readonly isMock: boolean;

  reviewQuestionnaire(
    input: SanitizedSurveyInput,
  ): Promise<QuestionnaireReviewOutput>;

  screenEthicsRisk(input: SanitizedSurveyInput): Promise<EthicsScreeningOutput>;
}
