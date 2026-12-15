import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";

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

  const { data: account } = await adminClient
    .from("ledger_accounts")
    .select("id")
    .eq("account_type", "respondent_available")
    .eq("owner_type", "user")
    .eq("owner_id", user.id)
    .maybeSingle();

  let availableSatang = 0;
  if (account) {
    const { data: entries } = await adminClient
      .from("ledger_entries")
      .select("direction, amount_satang")
      .eq("account_id", account.id);

    for (const entry of entries ?? []) {
      const amt = Number(entry.amount_satang ?? 0);
      availableSatang += entry.direction === "CREDIT" ? amt : -amt;
    }
  }

  const { data: withdrawals } = await supabase
    .from("withdrawal_requests")
    .select("id, amount_satang, fee_satang, status, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);

  return apiSuccess(
    {
      currency: "THB",
      availableSatang,
      withdrawals: withdrawals ?? [],
      note: "sandbox_balance_not_real_money",
    },
    200,
    { isMock: true, mode: "sandbox" },
  );
}
