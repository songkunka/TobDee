import { z } from "zod";

export const IN_FLIGHT_RESPONSE_STATUSES = [
  "STARTED",
  "SUBMITTED",
  "PENDING_REVIEW",
  "UNDER_REVIEW",
  "REJECTED_APPEALABLE",
  "APPEAL_OPEN",
] as const;

export type InFlightResponseStatus =
  (typeof IN_FLIGHT_RESPONSE_STATUSES)[number];

export const OPEN_REFUND_REQUEST_STATUSES = [
  "REQUESTED",
  "APPROVED",
  "PROCESSING",
] as const;

export type ProjectRefundStatus =
  | "REQUESTED"
  | "APPROVED"
  | "PROCESSING"
  | "COMPLETED"
  | "REJECTED"
  | "CANCELLED";

export type ProjectRefundBlockingReason =
  | "no_refundable_balance"
  | "in_flight_responses_exist"
  | "active_refund_request_in_progress"
  | "invalid_refund_amount";

export interface EvaluateProjectRefundEligibilityInput {
  availableSatang: number;
  reservedSatang: number;
  inFlightResponseCount: number;
  openRefundCount: number;
  requestedAmountSatang?: number;
}

export interface ProjectRefundEligibilityResult {
  eligible: boolean;
  maxRefundableSatang: number;
  blockingReasons: ProjectRefundBlockingReason[];
}

export interface ProjectRefundRequestItem {
  id: string;
  projectId: string;
  requesterUserId: string;
  amountSatang: number;
  status: ProjectRefundStatus;
  reason: string;
  destinationNote: string | null;
  transferRef: string | null;
  rejectionReason: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  ledgerTxId: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Pure domain policy evaluator for researcher project budget refund requests.
 * Refunds only draw from unreserved `availableSatang` and are blocked while
 * any response is still in-flight or another refund request is open.
 */
export function evaluateProjectRefundEligibility(
  input: EvaluateProjectRefundEligibilityInput,
): ProjectRefundEligibilityResult {
  const availableSatang =
    typeof input.availableSatang === "number" &&
    Number.isFinite(input.availableSatang)
      ? Math.max(0, Math.floor(input.availableSatang))
      : 0;
  const inFlightResponseCount =
    typeof input.inFlightResponseCount === "number" &&
    Number.isFinite(input.inFlightResponseCount)
      ? Math.max(0, Math.floor(input.inFlightResponseCount))
      : 0;
  const openRefundCount =
    typeof input.openRefundCount === "number" &&
    Number.isFinite(input.openRefundCount)
      ? Math.max(0, Math.floor(input.openRefundCount))
      : 0;

  const blockingReasons: ProjectRefundBlockingReason[] = [];

  if (availableSatang <= 0) {
    blockingReasons.push("no_refundable_balance");
  }
  if (inFlightResponseCount > 0) {
    blockingReasons.push("in_flight_responses_exist");
  }
  if (openRefundCount > 0) {
    blockingReasons.push("active_refund_request_in_progress");
  }
  if (input.requestedAmountSatang !== undefined) {
    if (
      !Number.isInteger(input.requestedAmountSatang) ||
      input.requestedAmountSatang <= 0 ||
      input.requestedAmountSatang > availableSatang
    ) {
      blockingReasons.push("invalid_refund_amount");
    }
  }

  const maxRefundableSatang =
    availableSatang > 0 && inFlightResponseCount === 0 && openRefundCount === 0
      ? availableSatang
      : 0;

  return {
    eligible: blockingReasons.length === 0,
    maxRefundableSatang,
    blockingReasons,
  };
}

export const projectRefundRequestCreateSchema = z
  .object({
    amount_satang: z.number().int().positive().max(100_000_000),
    reason: z
      .string()
      .trim()
      .min(5, "กรุณาระบุเหตุผลการขอคืนเงินอย่างน้อย 5 ตัวอักษร")
      .max(500, "เหตุผลการขอคืนเงินต้องไม่เกิน 500 ตัวอักษร"),
    destination_note: z
      .string()
      .trim()
      .max(200, "หมายเหตุช่องทางรับเงินคืนต้องไม่เกิน 200 ตัวอักษร")
      .optional()
      .nullable(),
  })
  .strict();

export const adminRefundDecisionSchema = z
  .object({
    action: z.enum(["approve", "complete", "reject"]),
    transfer_ref: z.string().trim().max(120).optional(),
    rejection_reason: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (
      val.action === "complete" &&
      (!val.transfer_ref || val.transfer_ref.length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["transfer_ref"],
        message: "กรุณาระบุหมายเลขอ้างอิงการโอนคืนอย่างน้อย 3 ตัวอักษร",
      });
    }
    if (
      val.action === "reject" &&
      (!val.rejection_reason || val.rejection_reason.length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejection_reason"],
        message: "กรุณาระบุเหตุผลการปฏิเสธคำขอคืนเงินอย่างน้อย 3 ตัวอักษร",
      });
    }
  });

/**
 * Detects PostgreSQL `42P01` or PostgREST `PGRST205` errors when a forward-only
 * migration table (`project_refund_requests`) has not yet been applied remotely.
 */
export function isMissingRelationError(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") {
    return true;
  }
  const msg = (error.message ?? "").toLowerCase();
  return (
    msg.includes("does not exist") ||
    msg.includes("could not find the table") ||
    msg.includes("schema cache")
  );
}

export function normalizeRefundRequestRow(
  row: Record<string, unknown>,
): ProjectRefundRequestItem {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    requesterUserId: String(row.requester_user_id),
    amountSatang: Number(row.amount_satang ?? 0),
    status: String(row.status) as ProjectRefundStatus,
    reason: String(row.reason ?? ""),
    destinationNote: row.destination_note ? String(row.destination_note) : null,
    transferRef: row.transfer_ref ? String(row.transfer_ref) : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    decidedBy: row.decided_by ? String(row.decided_by) : null,
    decidedAt: row.decided_at ? String(row.decided_at) : null,
    ledgerTxId: row.ledger_tx_id ? String(row.ledger_tx_id) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}
