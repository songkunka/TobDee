import {
  ethicsScreeningOutputSchema,
  questionnaireReviewOutputSchema,
  type AIProvider,
  type EthicsScreeningOutput,
  type QuestionnaireReviewOutput,
  type SanitizedSurveyInput,
} from "./interface";

const HIGH_RISK_CATEGORIES = new Set([
  "clinical_trial",
  "sensitive_health",
  "mental_health_trauma",
  "minors_vulnerable",
  "deception_high_risk",
]);

const SENSITIVE_KEYWORDS = [
  "สุขภาพจิต",
  "ความรุนแรง",
  "ผู้เยาว์",
  "โรคซึมเศร้า",
  "mental health",
  "trauma",
  "minor",
  "medical",
  "clinical",
];

export class MockAIProvider implements AIProvider {
  readonly providerName = "mock";
  readonly modelName = "mock-advisory-v1";
  readonly isMock = true;

  async reviewQuestionnaire(
    input: SanitizedSurveyInput,
  ): Promise<QuestionnaireReviewOutput> {
    const findings: QuestionnaireReviewOutput["findings"] = [];

    for (const q of input.questions) {
      if (q.text.includes("และ") && q.text.length > 35) {
        findings.push({
          findingId: `mock-db-${q.id}`,
          questionId: q.id,
          category: "double_barreled",
          severity: "warning",
          explanation:
            "คำถามอาจถามมากกว่าหนึ่งประเด็นในข้อเดียว (Mock advisory finding)",
          suggestedRewrite: null,
        });
      }
      if (
        (q.type === "single_choice" || q.type === "multiple_choice") &&
        (!q.options || q.options.length < 2)
      ) {
        findings.push({
          findingId: `mock-opt-${q.id}`,
          questionId: q.id,
          category: "missing_options",
          severity: "high",
          explanation: "คำถามแบบเลือกตอบควรมีตัวเลือกอย่างน้อย 2 ข้อ",
          suggestedRewrite: null,
        });
      }
    }

    return questionnaireReviewOutputSchema.parse({
      provider: this.providerName,
      model: this.modelName,
      promptVersion: "mock-q-v1",
      isMock: true,
      findings,
      isAutoApplied: false,
    });
  }

  async screenEthicsRisk(
    input: SanitizedSurveyInput,
  ): Promise<EthicsScreeningOutput> {
    const combinedText = [
      input.objective,
      ...input.questions.map((q) => q.text),
    ]
      .join(" ")
      .toLowerCase();

    const matchedKeywords = SENSITIVE_KEYWORDS.filter((kw) =>
      combinedText.includes(kw.toLowerCase()),
    );

    const isBlockedCategory = HIGH_RISK_CATEGORIES.has(input.category);

    let riskLevel: EthicsScreeningOutput["riskLevel"] = "low";
    const riskReasons: string[] = [];
    const recommendedActions: string[] = [];

    if (isBlockedCategory) {
      riskLevel = "critical";
      riskReasons.push(
        `Category '${input.category}' flagged for policy review (not an ethics decision)`,
      );
      recommendedActions.push("Route to human Admin / Ethics Reviewer immediately");
    } else if (matchedKeywords.length > 0) {
      riskLevel = "high";
      riskReasons.push(
        `Detected potentially sensitive keywords: ${matchedKeywords.join(", ")}`,
      );
      recommendedActions.push("Require human review and policy check before publish");
    } else if (input.category === "academic_research") {
      riskLevel = "medium";
      riskReasons.push(
        "Academic research category: confirm institutional ethics policy with human reviewer",
      );
      recommendedActions.push("Prepare documents listed in ethics_policies table");
    } else {
      riskLevel = "low";
      riskReasons.push("No high-risk signals detected by mock advisory check");
      recommendedActions.push("Proceed to Closed Beta Admin Review");
    }

    return ethicsScreeningOutputSchema.parse({
      provider: this.providerName,
      model: this.modelName,
      promptVersion: "mock-ethics-v1",
      isMock: true,
      riskLevel,
      riskReasons,
      recommendedActions,
      requiresHumanReview: riskLevel !== "low" || true, // Closed Beta: always human-reviewed
      isEthicsApproval: false,
      canDecideEthics: false,
    });
  }
}
