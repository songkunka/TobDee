import type { SupabaseClient } from "@supabase/supabase-js";

export type LedgerAccountType =
  | "external_clearing"
  | "project_available"
  | "project_reserved"
  | "respondent_available"
  | "platform_revenue"
  | "withdrawal_pending"
  | "fee_revenue";

export type LedgerOwnerType = "platform" | "project" | "user" | "external";
export type LedgerDirection = "DEBIT" | "CREDIT";

export interface LedgerEntrySpec {
  account_type: LedgerAccountType;
  owner_type: LedgerOwnerType;
  owner_id: string;
  direction: LedgerDirection;
  amount_satang: number;
}

export type LedgerTxType =
  | "PROJECT_TOPUP"
  | "PROJECT_RESERVE"
  | "REWARD_SETTLED"
  | "RESERVE_RELEASED"
  | "WITHDRAWAL_REQUESTED"
  | "WITHDRAWAL_COMPLETED"
  | "WITHDRAWAL_FAILED"
  | "REFUND";

export function assertBalancedEntries(entries: readonly LedgerEntrySpec[]): void {
  if (entries.length < 2) {
    throw new Error("Double-entry transaction requires at least 2 entries.");
  }

  let debitSum = 0;
  let creditSum = 0;

  for (const e of entries) {
    if (!Number.isInteger(e.amount_satang) || e.amount_satang <= 0) {
      throw new Error("Every ledger entry amount_satang must be a positive integer.");
    }
    if (e.direction === "DEBIT") {
      debitSum += e.amount_satang;
    } else {
      creditSum += e.amount_satang;
    }
  }

  if (debitSum !== creditSum) {
    throw new Error(
      `Unbalanced double-entry transaction: DEBIT (${debitSum}) !== CREDIT (${creditSum}).`,
    );
  }
}

export function buildTopupEntries(
  projectId: string,
  amountSatang: number,
  clearingOwnerId = "sandbox_gateway",
): LedgerEntrySpec[] {
  const entries: LedgerEntrySpec[] = [
    {
      account_type: "external_clearing",
      owner_type: "external",
      owner_id: clearingOwnerId,
      direction: "DEBIT",
      amount_satang: amountSatang,
    },
    {
      account_type: "project_available",
      owner_type: "project",
      owner_id: projectId,
      direction: "CREDIT",
      amount_satang: amountSatang,
    },
  ];
  assertBalancedEntries(entries);
  return entries;
}

export function buildProjectRefundEntries(
  projectId: string,
  amountSatang: number,
  clearingOwnerId = "sandbox_gateway",
): LedgerEntrySpec[] {
  const entries: LedgerEntrySpec[] = [
    {
      account_type: "project_available",
      owner_type: "project",
      owner_id: projectId,
      direction: "DEBIT",
      amount_satang: amountSatang,
    },
    {
      account_type: "external_clearing",
      owner_type: "external",
      owner_id: clearingOwnerId,
      direction: "CREDIT",
      amount_satang: amountSatang,
    },
  ];
  assertBalancedEntries(entries);
  return entries;
}

export function buildProjectReserveEntries(
  projectId: string,
  totalReserveSatang: number,
): LedgerEntrySpec[] {
  const entries: LedgerEntrySpec[] = [
    {
      account_type: "project_available",
      owner_type: "project",
      owner_id: projectId,
      direction: "DEBIT",
      amount_satang: totalReserveSatang,
    },
    {
      account_type: "project_reserved",
      owner_type: "project",
      owner_id: projectId,
      direction: "CREDIT",
      amount_satang: totalReserveSatang,
    },
  ];
  assertBalancedEntries(entries);
  return entries;
}

/**
 * Architecture v2 Choice A:
 * Separates respondent reward from platform_revenue (added on top of reward).
 */
export function buildRewardSettlementEntries(input: {
  projectId: string;
  respondentUserId: string;
  rewardSatang: number;
  platformFeeSatang: number;
}): LedgerEntrySpec[] {
  const totalSatang = input.rewardSatang + input.platformFeeSatang;
  const entries: LedgerEntrySpec[] = [
    {
      account_type: "project_reserved",
      owner_type: "project",
      owner_id: input.projectId,
      direction: "DEBIT",
      amount_satang: totalSatang,
    },
    {
      account_type: "respondent_available",
      owner_type: "user",
      owner_id: input.respondentUserId,
      direction: "CREDIT",
      amount_satang: input.rewardSatang,
    },
  ];

  if (input.platformFeeSatang > 0) {
    entries.push({
      account_type: "platform_revenue",
      owner_type: "platform",
      owner_id: "tobdee",
      direction: "CREDIT",
      amount_satang: input.platformFeeSatang,
    });
  }

  assertBalancedEntries(entries);
  return entries;
}

/**
 * Called ONLY when a response reaches REJECTED_FINAL (after appeal window/decision).
 */
export function buildReserveReleaseEntries(
  projectId: string,
  totalSatang: number,
): LedgerEntrySpec[] {
  const entries: LedgerEntrySpec[] = [
    {
      account_type: "project_reserved",
      owner_type: "project",
      owner_id: projectId,
      direction: "DEBIT",
      amount_satang: totalSatang,
    },
    {
      account_type: "project_available",
      owner_type: "project",
      owner_id: projectId,
      direction: "CREDIT",
      amount_satang: totalSatang,
    },
  ];
  assertBalancedEntries(entries);
  return entries;
}

export function buildWithdrawalRequestEntries(
  userId: string,
  totalDebitSatang: number,
): LedgerEntrySpec[] {
  const entries: LedgerEntrySpec[] = [
    {
      account_type: "respondent_available",
      owner_type: "user",
      owner_id: userId,
      direction: "DEBIT",
      amount_satang: totalDebitSatang,
    },
    {
      account_type: "withdrawal_pending",
      owner_type: "user",
      owner_id: userId,
      direction: "CREDIT",
      amount_satang: totalDebitSatang,
    },
  ];
  assertBalancedEntries(entries);
  return entries;
}

export function buildWithdrawalCompletedEntries(input: {
  userId: string;
  payoutSatang: number;
  feeSatang: number;
}): LedgerEntrySpec[] {
  const totalSatang = input.payoutSatang + input.feeSatang;
  const entries: LedgerEntrySpec[] = [
    {
      account_type: "withdrawal_pending",
      owner_type: "user",
      owner_id: input.userId,
      direction: "DEBIT",
      amount_satang: totalSatang,
    },
    {
      account_type: "external_clearing",
      owner_type: "external",
      owner_id: "sandbox_gateway",
      direction: "CREDIT",
      amount_satang: input.payoutSatang,
    },
  ];

  if (input.feeSatang > 0) {
    entries.push({
      account_type: "fee_revenue",
      owner_type: "platform",
      owner_id: "tobdee",
      direction: "CREDIT",
      amount_satang: input.feeSatang,
    });
  }

  assertBalancedEntries(entries);
  return entries;
}

export function buildWithdrawalFailureReversalEntries(
  userId: string,
  totalSatang: number,
): LedgerEntrySpec[] {
  const entries: LedgerEntrySpec[] = [
    {
      account_type: "withdrawal_pending",
      owner_type: "user",
      owner_id: userId,
      direction: "DEBIT",
      amount_satang: totalSatang,
    },
    {
      account_type: "respondent_available",
      owner_type: "user",
      owner_id: userId,
      direction: "CREDIT",
      amount_satang: totalSatang,
    },
  ];
  assertBalancedEntries(entries);
  return entries;
}

export async function postLedgerTransaction(
  adminClient: SupabaseClient,
  input: {
    idempotencyKey: string;
    txType: LedgerTxType;
    referenceType: string;
    referenceId: string;
    mode: "sandbox" | "live";
    createdBy: string | null;
    metadata?: Record<string, unknown>;
    entries: readonly LedgerEntrySpec[];
  },
): Promise<string> {
  assertBalancedEntries(input.entries);

  const { data, error } = await adminClient.rpc("post_double_entry_tx", {
    p_idempotency_key: input.idempotencyKey,
    p_tx_type: input.txType,
    p_reference_type: input.referenceType,
    p_reference_id: input.referenceId,
    p_mode: input.mode,
    p_created_by: input.createdBy,
    p_metadata_json: input.metadata ?? {},
    p_entries: input.entries,
  });

  if (error || !data) {
    throw new Error(`Ledger posting failed: ${error?.message ?? "unknown"}`);
  }

  return data as string;
}
