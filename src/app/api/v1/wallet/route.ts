import { apiError, apiSuccess } from "@/lib/api/response";
import { runtimePolicy } from "@/lib/env";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { DEFAULT_SYSTEM_CONFIGS } from "@/modules/config/pricing";
import { computeWalletBalances } from "@/modules/wallet/balances";
import {
  evaluateWithdrawalReadiness,
  parseWithdrawalPayoutMode,
} from "@/modules/wallet/withdrawals";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  if (!supabase || !adminClient) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  }

  const [balanceRes, withdrawalsRes, configRes] = await Promise.all([
    computeWalletBalances(adminClient, user.id),
    supabase
      .from("withdrawal_requests")
      .select("id, amount_satang, fee_satang, status, failure_reason, created_at, updated_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
    adminClient
      .from("system_configs")
      .select("key, value_json")
      .in("key", [
        "withdrawal_payout_mode",
        "min_withdrawal_satang",
        "withdrawal_fee_satang",
        "service_fee_charging_enabled",
      ]),
  ]);

  if (!balanceRes.ok || withdrawalsRes.error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const cfg = new Map<string, unknown>(
    (configRes.data ?? []).map((r) => [String(r.key), r.value_json]),
  );
  const mode = parseWithdrawalPayoutMode(
    cfg.get("withdrawal_payout_mode") ?? DEFAULT_SYSTEM_CONFIGS.withdrawal_payout_mode,
  );
  const minWithdrawalSatang = cfg.has("min_withdrawal_satang")
    ? Number(cfg.get("min_withdrawal_satang"))
    : DEFAULT_SYSTEM_CONFIGS.min_withdrawal_satang;
  const serviceFeeChargingEnabled = cfg.has("service_fee_charging_enabled")
    ? Boolean(cfg.get("service_fee_charging_enabled"))
    : DEFAULT_SYSTEM_CONFIGS.service_fee_charging_enabled;
  const withdrawalFeeSatang = serviceFeeChargingEnabled
    ? Number(cfg.get("withdrawal_fee_satang") ?? DEFAULT_SYSTEM_CONFIGS.withdrawal_fee_satang)
    : 0;

  const rt = runtimePolicy();
  const withdrawalPolicy = evaluateWithdrawalReadiness({
    mode,
    liveServices: rt.liveServices,
    accountWritesAllowed: rt.accountWrites && (rt.sandboxWrites || rt.liveServices),
    minWithdrawalSatang,
    withdrawalFeeSatang,
  });

  return apiSuccess(
    {
      currency: "THB",
      availableSatang: balanceRes.balances.availableSatang,
      pendingWithdrawalSatang: balanceRes.balances.pendingWithdrawalSatang,
      heldSatang: balanceRes.balances.heldSatang,
      withdrawals: withdrawalsRes.data ?? [],
      withdrawalPolicy,
    },
    200,
  );
}
