export interface EthicsPolicyRule {
  category: string;
  requiresEcIrb: boolean;
  requiredDocTypes: readonly string[];
  isBlockedInMvp: boolean;
}

export interface PublishGateInput {
  surveyVersionId: string;
  questionCount: number;
  hasConsentSnapshot: boolean;
  hasAiEthicsScreeningForCurrentVersion: boolean;
  policy: EthicsPolicyRule;
  /**
   * Set strictly by Policy (ethics_policies) or Human Reviewer — NEVER by AI alone.
   */
  requiresEthicsApproval: boolean;
  ethicsReviewForCurrentVersion: {
    decision: "APPROVED" | "NEEDS_REVISION" | "REJECTED";
    expiryDate: string | null;
  } | null;
  /**
   * Closed Beta Choice B: when true, EVERY project must pass ADMIN_REVIEW.
   */
  requireAdminReviewAllProjects: boolean;
  isFirstProject: boolean;
  adminReviewForCurrentVersion: {
    decision: "APPROVED_FOR_PLATFORM" | "NEEDS_REVISION" | "REJECTED";
  } | null;
  totalTargetCount: number;
  totalCostPerResponseSatang: number;
  walletAvailableSatang: number;
  now?: Date;
}

export interface PublishGateBlocker {
  code:
    | "MISSING_QUOTA"
    | "MISSING_QUESTIONS"
    | "MISSING_CONSENT"
    | "MISSING_AI_ETHICS_SCREENING"
    | "CATEGORY_BLOCKED_IN_MVP"
    | "ETHICS_REVIEW_MISSING_OR_NOT_APPROVED"
    | "ETHICS_APPROVAL_EXPIRED"
    | "ADMIN_REVIEW_REQUIRED"
    | "INSUFFICIENT_PROJECT_FUNDING";
  message: string;
}

export interface PublishGateResult {
  canPublish: boolean;
  requiredFundingSatang: number;
  blockers: PublishGateBlocker[];
}

/**
 * Evaluates all 6 Architecture v2 Publish Gate rules server-side.
 * Never trusts client-side status or AI ethics claims.
 */
export function evaluatePublishGate(input: PublishGateInput): PublishGateResult {
  const blockers: PublishGateBlocker[] = [];
  const now = input.now ?? new Date();

  // Rule 1: Survey content & consent snapshot present.
  if (input.questionCount < 1) {
    blockers.push({
      code: "MISSING_QUESTIONS",
      message: "Survey version must contain at least one question before publishing.",
    });
  }
  if (!input.hasConsentSnapshot) {
    blockers.push({
      code: "MISSING_CONSENT",
      message: "Participant information & consent snapshot is required before publishing.",
    });
  }

  // Rule 2: Advisory AI ethics screening recorded for the current version.
  if (!input.hasAiEthicsScreeningForCurrentVersion) {
    blockers.push({
      code: "MISSING_AI_ETHICS_SCREENING",
      message: "AI advisory ethics screening must be run for the current survey version.",
    });
  }

  // Rule 3: Category not blocked in MVP policy.
  if (input.policy.isBlockedInMvp) {
    blockers.push({
      code: "CATEGORY_BLOCKED_IN_MVP",
      message: `Category '${input.policy.category}' is blocked in MVP by platform policy.`,
    });
  }

  // Rule 4: Policy/Human-required EC/IRB ethics review valid & unexpired for current version.
  if (input.requiresEthicsApproval || input.policy.requiresEcIrb) {
    if (
      !input.ethicsReviewForCurrentVersion ||
      input.ethicsReviewForCurrentVersion.decision !== "APPROVED"
    ) {
      blockers.push({
        code: "ETHICS_REVIEW_MISSING_OR_NOT_APPROVED",
        message: "Approved human ethics document review is required for this survey version.",
      });
    } else if (input.ethicsReviewForCurrentVersion.expiryDate) {
      const expiryMs = Date.parse(input.ethicsReviewForCurrentVersion.expiryDate);
      if (Number.isNaN(expiryMs) || expiryMs <= now.getTime()) {
        blockers.push({
          code: "ETHICS_APPROVAL_EXPIRED",
          message: "Ethics approval evidence has expired and requires re-review.",
        });
      }
    }
  }

  // Rule 5: Closed Beta Choice B — Admin Review required for ALL projects (or first project).
  if (input.requireAdminReviewAllProjects || input.isFirstProject) {
    if (
      !input.adminReviewForCurrentVersion ||
      input.adminReviewForCurrentVersion.decision !== "APPROVED_FOR_PLATFORM"
    ) {
      blockers.push({
        code: "ADMIN_REVIEW_REQUIRED",
        message: "Admin review approval is required for the current version before publishing.",
      });
    }
  }

  if (!Number.isSafeInteger(input.totalTargetCount) || input.totalTargetCount < 1) {
    blockers.push({ code: 'MISSING_QUOTA', message: 'Set a positive target count before publishing.' });
  }

  // Rule 6: Project wallet must fully cover target * (reward + platform fee).
  const requiredFundingSatang =
    Math.max(0, input.totalTargetCount) *
    Math.max(0, input.totalCostPerResponseSatang);

  if (input.walletAvailableSatang < requiredFundingSatang) {
    blockers.push({
      code: "INSUFFICIENT_PROJECT_FUNDING",
      message: `Project wallet balance (${input.walletAvailableSatang} satang) is below required funding (${requiredFundingSatang} satang).`,
    });
  }

  return {
    canPublish: blockers.length === 0,
    requiredFundingSatang,
    blockers,
  };
}
