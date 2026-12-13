export interface PreErasureObligationCounts {
  pendingReviewResponses: number;
  underReviewResponses: number;
  openAppeals: number;
  activeWithdrawals: number;
}

export interface PreErasureGateResult {
  canEraseImmediately: boolean;
  initialStatus: "REQUESTED" | "PENDING_OBLIGATIONS";
  blockingReasons: string[];
}

/**
 * Architecture v2 PDPA Right to Erasure Pre-Gate:
 * Evaluates whether a user has unsettled rewards, appeals, or withdrawals
 * before identity erasure & response anonymization can proceed.
 */
export function evaluatePreErasureGate(
  counts: PreErasureObligationCounts,
): PreErasureGateResult {
  const blockingReasons: string[] = [];

  if (counts.pendingReviewResponses > 0) {
    blockingReasons.push("pending_review_rewards");
  }
  if (counts.underReviewResponses > 0) {
    blockingReasons.push("under_review_responses");
  }
  if (counts.openAppeals > 0) {
    blockingReasons.push("open_appeals");
  }
  if (counts.activeWithdrawals > 0) {
    blockingReasons.push("active_withdrawals");
  }

  return {
    canEraseImmediately: blockingReasons.length === 0,
    initialStatus:
      blockingReasons.length === 0 ? "REQUESTED" : "PENDING_OBLIGATIONS",
    blockingReasons,
  };
}
