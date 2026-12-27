export type WithdrawalPayoutMode = "disabled" | "manual" | "batch" | "instant";

export type WithdrawalStatus =
  | "REQUESTED"
  | "RISK_CHECK"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export const ACTIVE_WITHDRAWAL_STATUSES: readonly WithdrawalStatus[] = [
  "REQUESTED",
  "RISK_CHECK",
  "PROCESSING",
] as const;

export const HELD_RESPONSE_STATUSES = [
  "PENDING_REVIEW",
  "UNDER_REVIEW",
  "REJECTED_APPEALABLE",
  "APPEAL_OPEN",
] as const;

export interface WithdrawalStatusMeta {
  label: string;
  tone: "pending" | "success" | "danger" | "muted";
}

export const WITHDRAWAL_STATUS_META: Record<WithdrawalStatus, WithdrawalStatusMeta> = {
  REQUESTED: { label: "รอตรวจสอบ", tone: "pending" },
  RISK_CHECK: { label: "ตรวจความปลอดภัย", tone: "pending" },
  PROCESSING: { label: "กำลังโอนเงิน", tone: "pending" },
  COMPLETED: { label: "โอนสำเร็จ", tone: "success" },
  FAILED: { label: "โอนไม่สำเร็จ — คืนยอดแล้ว", tone: "danger" },
  CANCELLED: { label: "ยกเลิกแล้ว", tone: "muted" },
};

export function getWithdrawalStatusMeta(status: string): WithdrawalStatusMeta {
  if (Object.hasOwn(WITHDRAWAL_STATUS_META, status)) {
    return WITHDRAWAL_STATUS_META[status as WithdrawalStatus];
  }
  return { label: status, tone: "muted" };
}

export function parseWithdrawalPayoutMode(raw: unknown): WithdrawalPayoutMode {
  if (raw === "manual" || raw === "batch" || raw === "instant" || raw === "disabled") {
    return raw;
  }
  return "disabled";
}

export interface WithdrawalPolicySummary {
  enabled: boolean;
  mode: WithdrawalPayoutMode;
  minWithdrawalSatang: number;
  withdrawalFeeSatang: number;
  reasonCode:
    | null
    | "withdrawals_disabled"
    | "live_payout_provider_required"
    | "writes_disabled";
  missingRequirements: string[];
}

/**
 * Evaluates whether live withdrawal submissions may be accepted.
 * Remains strictly disabled (`enabled: false`) until the operator explicitly
 * selects a payout mode (`manual` / `batch` / `instant`) and satisfies runtime
 * prerequisites. Never pretends withdrawals are live when prerequisites are missing.
 */
export function evaluateWithdrawalReadiness(input: {
  mode: WithdrawalPayoutMode;
  liveServices: boolean;
  accountWritesAllowed: boolean;
  minWithdrawalSatang: number;
  withdrawalFeeSatang: number;
}): WithdrawalPolicySummary {
  const missingRequirements: string[] = [];

  if (!input.accountWritesAllowed) {
    missingRequirements.push("runtime_account_writes_enabled");
    return {
      enabled: false,
      mode: "disabled",
      minWithdrawalSatang: input.minWithdrawalSatang,
      withdrawalFeeSatang: input.withdrawalFeeSatang,
      reasonCode: "writes_disabled",
      missingRequirements,
    };
  }

  if (input.mode === "disabled") {
    missingRequirements.push(
      "select_payout_mode_manual_batch_or_instant",
      "verify_payout_provider_and_kyc_name_matching",
      "confirm_min_withdrawal_tax_and_sla_policy",
    );
    return {
      enabled: false,
      mode: "disabled",
      minWithdrawalSatang: input.minWithdrawalSatang,
      withdrawalFeeSatang: input.withdrawalFeeSatang,
      reasonCode: "withdrawals_disabled",
      missingRequirements,
    };
  }

  if (input.mode === "instant" && !input.liveServices) {
    missingRequirements.push("live_instant_payout_provider_connected");
    return {
      enabled: false,
      mode: input.mode,
      minWithdrawalSatang: input.minWithdrawalSatang,
      withdrawalFeeSatang: input.withdrawalFeeSatang,
      reasonCode: "live_payout_provider_required",
      missingRequirements,
    };
  }

  return {
    enabled: true,
    mode: input.mode,
    minWithdrawalSatang: input.minWithdrawalSatang,
    withdrawalFeeSatang: input.withdrawalFeeSatang,
    reasonCode: null,
    missingRequirements: [],
  };
}

export interface PayoutModeCostInput {
  monthlyPayoutCount: number;
  averagePayoutSatang: number;
  manualTransferFeeSatang: number;
  manualOpsCostPerPayoutSatang: number;
  batchTransferFeeSatang: number;
  batchMonthlyFixedSatang: number;
  batchRunsPerMonth: number;
  batchOpsCostPerRunSatang: number;
  instantApiFeeSatang: number;
  instantMonthlyFixedSatang: number;
}

export interface PayoutModeComparisonRow {
  mode: "manual" | "batch" | "instant";
  monthlyPayoutCount: number;
  monthlyVolumeSatang: number;
  monthlyTransferFeeSatang: number;
  monthlyOpsAndFixedSatang: number;
  totalMonthlyCostSatang: number;
  costPerPayoutSatang: number;
  costAsPctOfVolume: number;
}

/**
 * Vendor-neutral comparison of Manual vs Batch vs Instant payout operating modes
 * in integer satang to guide budget, minimum-withdrawal, and SLA decisions.
 */
export function comparePayoutModes(
  input: PayoutModeCostInput,
): {
  manual: PayoutModeComparisonRow;
  batch: PayoutModeComparisonRow;
  instant: PayoutModeComparisonRow;
} {
  const count = Math.max(0, Math.floor(input.monthlyPayoutCount));
  const volume = count * input.averagePayoutSatang;

  const build = (
    mode: "manual" | "batch" | "instant",
    transferFee: number,
    opsAndFixed: number,
  ): PayoutModeComparisonRow => {
    const total = transferFee + opsAndFixed;
    return {
      mode,
      monthlyPayoutCount: count,
      monthlyVolumeSatang: volume,
      monthlyTransferFeeSatang: transferFee,
      monthlyOpsAndFixedSatang: opsAndFixed,
      totalMonthlyCostSatang: total,
      costPerPayoutSatang: count > 0 ? Math.round(total / count) : 0,
      costAsPctOfVolume: volume > 0 ? Math.round((total / volume) * 10000) / 100 : 0,
    };
  };

  return {
    manual: build(
      "manual",
      count * input.manualTransferFeeSatang,
      count * input.manualOpsCostPerPayoutSatang,
    ),
    batch: build(
      "batch",
      count * input.batchTransferFeeSatang,
      input.batchMonthlyFixedSatang +
        input.batchRunsPerMonth * input.batchOpsCostPerRunSatang,
    ),
    instant: build(
      "instant",
      count * input.instantApiFeeSatang,
      input.instantMonthlyFixedSatang,
    ),
  };
}
