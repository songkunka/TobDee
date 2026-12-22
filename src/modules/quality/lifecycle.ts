import type { AppRole } from "@/lib/security/rbac";

export const FLAG_REASON_CODES = [
  "straight_lining",
  "contradictory_answers",
  "speeding_extreme",
  "off_topic_spam",
  "failed_screening",
  "duplicate_pattern",
] as const;

export type FlagReasonCode = (typeof FLAG_REASON_CODES)[number];

export const RESPONSE_STATUSES = [
  "STARTED",
  "EXPIRED",
  "SUBMITTED",
  "PENDING_REVIEW",
  "UNDER_REVIEW",
  "APPROVED",
  "REJECTED_APPEALABLE",
  "APPEAL_OPEN",
  "REJECTED_FINAL",
  "WITHDRAWN",
] as const;

export type ResponseStatus = (typeof RESPONSE_STATUSES)[number];

export function computeQualityReviewEndsAt(
  submittedAtIso: string,
  qualityReviewWindowHours: number,
): string {
  const baseMs = Date.parse(submittedAtIso);
  return new Date(baseMs + qualityReviewWindowHours * 60 * 60 * 1000).toISOString();
}

/**
 * Architecture v2 rule:
 * Appeal Window ONLY starts when the rejection notification is actually sent to the respondent.
 */
export function computeAppealDeadlineFromNotification(
  rejectedNotifiedAtIso: string,
  appealWindowHours: number,
): string {
  const baseMs = Date.parse(rejectedNotifiedAtIso);
  return new Date(baseMs + appealWindowHours * 60 * 60 * 1000).toISOString();
}

export function canTransitionResponseStatus(input: {
  from: ResponseStatus;
  to: ResponseStatus;
  actorRole: AppRole | "system";
  appealDeadlineAt?: string | null;
  now?: Date;
}): { allowed: boolean; reason?: string } {
  const now = input.now ?? new Date();

  // Hard invariant: Standard users / creators can NEVER reject responses or release rewards directly.
  if (
    input.actorRole === "user" &&
    (input.to === "REJECTED_APPEALABLE" ||
      input.to === "REJECTED_FINAL" ||
      input.to === "APPROVED")
  ) {
    return { allowed: false, reason: "researcher_flag_only" };
  }

  const allowedMap: Record<ResponseStatus, readonly ResponseStatus[]> = {
    STARTED: ["EXPIRED", "SUBMITTED", "WITHDRAWN"],
    EXPIRED: [],
    SUBMITTED: ["PENDING_REVIEW", "UNDER_REVIEW"],
    PENDING_REVIEW: ["APPROVED", "UNDER_REVIEW"],
    UNDER_REVIEW: ["APPROVED", "REJECTED_APPEALABLE"],
    APPROVED: [],
    REJECTED_APPEALABLE: ["APPEAL_OPEN", "REJECTED_FINAL"],
    APPEAL_OPEN: ["APPROVED", "REJECTED_FINAL"],
    REJECTED_FINAL: [],
    WITHDRAWN: [],
  };

  if (!allowedMap[input.from].includes(input.to)) {
    return { allowed: false, reason: `invalid_transition:${input.from}->${input.to}` };
  }

  if (
    (input.from === "UNDER_REVIEW" &&
      (input.to === "APPROVED" || input.to === "REJECTED_APPEALABLE")) ||
    (input.from === "APPEAL_OPEN" &&
      (input.to === "APPROVED" || input.to === "REJECTED_FINAL"))
  ) {
    if (input.actorRole !== "admin") {
      return { allowed: false, reason: "admin_role_required" };
    }
  }

  if (input.from === "REJECTED_APPEALABLE" && input.to === "APPEAL_OPEN") {
    if (input.actorRole !== "user") {
      return { allowed: false, reason: "respondent_role_required" };
    }
    if (!input.appealDeadlineAt) {
      return { allowed: false, reason: "appeal_notification_pending" };
    }
    if (now.getTime() > Date.parse(input.appealDeadlineAt)) {
      return { allowed: false, reason: "appeal_window_expired" };
    }
  }

  if (input.from === "REJECTED_APPEALABLE" && input.to === "REJECTED_FINAL") {
    if (input.actorRole !== "system" && input.actorRole !== "admin") {
      return { allowed: false, reason: "system_or_admin_required" };
    }
    if (!input.appealDeadlineAt) {
      return { allowed: false, reason: "appeal_notification_pending" };
    }
    if (now.getTime() <= Date.parse(input.appealDeadlineAt)) {
      return { allowed: false, reason: "appeal_window_still_open" };
    }
  }

  return { allowed: true };
}
