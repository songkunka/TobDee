import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ACTIVE_WITHDRAWAL_STATUSES,
  HELD_RESPONSE_STATUSES,
} from "./withdrawals";

const PAGE_SIZE = 1000;

export interface WalletBalances {
  availableSatang: number;
  pendingWithdrawalSatang: number;
  heldSatang: number;
}

export async function computeAvailableBalanceSatang(
  adminClient: SupabaseClient,
  userId: string,
): Promise<{ ok: true; availableSatang: number } | { ok: false }> {
  // Prefer SQL-side SUM RPC (zero PostgREST 1,000-row truncation).
  const rpcRes = await adminClient.rpc("get_respondent_available_satang", {
    p_user_id: userId,
  });
  if (!rpcRes.error && rpcRes.data !== null && rpcRes.data !== undefined) {
    return { ok: true, availableSatang: Number(rpcRes.data) };
  }

  const { data: account, error: accErr } = await adminClient
    .from("ledger_accounts")
    .select("id")
    .eq("account_type", "respondent_available")
    .eq("owner_type", "user")
    .eq("owner_id", userId)
    .maybeSingle();

  if (accErr) return { ok: false };
  if (!account) return { ok: true, availableSatang: 0 };

  let availableSatang = 0;
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data: rows, error } = await adminClient
      .from("ledger_entries")
      .select("direction, amount_satang")
      .eq("account_id", account.id)
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) return { ok: false };
    const batch = rows ?? [];
    for (const entry of batch) {
      const amt = Number(entry.amount_satang ?? 0);
      availableSatang += entry.direction === "CREDIT" ? amt : -amt;
    }
    if (batch.length < PAGE_SIZE) break;
  }

  return { ok: true, availableSatang };
}

/**
 * Computes the three distinct respondent wallet buckets:
 * 1. availableSatang: settled rewards ready for withdrawal (`respondent_available`)
 * 2. pendingWithdrawalSatang: locked in active withdrawal requests (`REQUESTED` / `RISK_CHECK` / `PROCESSING`)
 * 3. heldSatang: submitted responses awaiting quality review or appeal finalization
 */
export async function computeWalletBalances(
  adminClient: SupabaseClient,
  userId: string,
): Promise<{ ok: true; balances: WalletBalances } | { ok: false }> {
  const [availRes, pendingWdRes, profileRes] = await Promise.all([
    computeAvailableBalanceSatang(adminClient, userId),
    adminClient
      .from("withdrawal_requests")
      .select("amount_satang, fee_satang")
      .eq("user_id", userId)
      .in("status", [...ACTIVE_WITHDRAWAL_STATUSES]),
    adminClient
      .from("respondent_profiles")
      .select("pseudonym_id")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (!availRes.ok || pendingWdRes.error) {
    return { ok: false };
  }

  const pendingWithdrawalSatang = (pendingWdRes.data ?? []).reduce(
    (sum, row) => sum + Number(row.amount_satang ?? 0) + Number(row.fee_satang ?? 0),
    0,
  );

  let heldSatang = 0;
  const pseudonymId = profileRes.data?.pseudonym_id
    ? String(profileRes.data.pseudonym_id)
    : null;

  if (pseudonymId) {
    const { data: heldRows, error: heldErr } = await adminClient
      .from("survey_responses")
      .select("id, survey_versions(reward_satang_snapshot)")
      .eq("pseudonym_id", pseudonymId)
      .in("status", [...HELD_RESPONSE_STATUSES]);

    if (heldErr) {
      return { ok: false };
    }

    heldSatang = (heldRows ?? []).reduce((sum, row) => {
      const ver = Array.isArray(row.survey_versions)
        ? row.survey_versions[0]
        : row.survey_versions;
      return sum + Number(ver?.reward_satang_snapshot ?? 0);
    }, 0);
  }

  return {
    ok: true,
    balances: {
      availableSatang: availRes.availableSatang,
      pendingWithdrawalSatang,
      heldSatang,
    },
  };
}
