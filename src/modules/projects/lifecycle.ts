import type { AppRole } from "@/lib/security/rbac";

export const PROJECT_STATUSES = [
  "DRAFT",
  "AI_SCREENING",
  "NEEDS_ETHICS_REVIEW",
  "WAITING_FOR_DOCUMENTS",
  "DOCUMENT_REVIEW",
  "ADMIN_REVIEW",
  "NEEDS_REVISION",
  "FUNDING_REQUIRED",
  "READY_TO_PUBLISH",
  "PUBLISHED",
  "PAUSED",
  "CLOSED",
  "REJECTED",
  "EXPIRED",
] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

const ALLOWED_TRANSITIONS: Record<ProjectStatus, readonly ProjectStatus[]> = {
  DRAFT: ["AI_SCREENING"],
  AI_SCREENING: ["DRAFT", "NEEDS_ETHICS_REVIEW", "ADMIN_REVIEW", "FUNDING_REQUIRED"],
  NEEDS_ETHICS_REVIEW: ["WAITING_FOR_DOCUMENTS", "NEEDS_REVISION"],
  WAITING_FOR_DOCUMENTS: ["DOCUMENT_REVIEW", "DRAFT"],
  DOCUMENT_REVIEW: ["NEEDS_REVISION", "ADMIN_REVIEW", "REJECTED"],
  ADMIN_REVIEW: ["NEEDS_REVISION", "REJECTED", "FUNDING_REQUIRED"],
  NEEDS_REVISION: ["DRAFT", "WAITING_FOR_DOCUMENTS", "AI_SCREENING"],
  FUNDING_REQUIRED: ["READY_TO_PUBLISH", "PAUSED", "CLOSED"],
  READY_TO_PUBLISH: ["PUBLISHED", "FUNDING_REQUIRED", "PAUSED"],
  PUBLISHED: ["PAUSED", "CLOSED", "EXPIRED"],
  PAUSED: ["PUBLISHED", "CLOSED"],
  CLOSED: [],
  REJECTED: [],
  EXPIRED: ["DOCUMENT_REVIEW", "CLOSED"],
};

export interface TransitionCheckInput {
  from: ProjectStatus;
  to: ProjectStatus;
  actorRole: AppRole;
  /**
   * Closed Beta Policy (Architecture v2 Choice B):
   * When true, EVERY project must pass ADMIN_REVIEW before FUNDING_REQUIRED.
   */
  requireAdminReviewAllProjects: boolean;
  requiresEthicsApproval: boolean;
}

export interface TransitionCheckResult {
  allowed: boolean;
  reason?: string;
}

export function canTransitionProjectStatus(
  input: TransitionCheckInput,
): TransitionCheckResult {
  const allowedNext = ALLOWED_TRANSITIONS[input.from];
  if (!allowedNext.includes(input.to)) {
    return {
      allowed: false,
      reason: `invalid_transition:${input.from}->${input.to}`,
    };
  }

  // Closed Beta Choice B: never skip ADMIN_REVIEW directly from AI_SCREENING.
  if (
    input.from === "AI_SCREENING" &&
    input.to === "FUNDING_REQUIRED" &&
    (input.requireAdminReviewAllProjects || input.requiresEthicsApproval)
  ) {
    return {
      allowed: false,
      reason: "admin_review_required_in_closed_beta",
    };
  }

  // Only Admin can approve out of ADMIN_REVIEW or reject projects.
  if (
    (input.from === "ADMIN_REVIEW" && input.to === "FUNDING_REQUIRED") ||
    (input.to === "REJECTED" && input.from !== "DOCUMENT_REVIEW")
  ) {
    if (input.actorRole !== "admin") {
      return { allowed: false, reason: "admin_role_required" };
    }
  }

  // Only Admin or Ethics Reviewer can decide DOCUMENT_REVIEW.
  if (
    input.from === "DOCUMENT_REVIEW" &&
    input.actorRole !== "admin" &&
    input.actorRole !== "ethics_reviewer"
  ) {
    return { allowed: false, reason: "reviewer_role_required" };
  }

  return { allowed: true };
}
