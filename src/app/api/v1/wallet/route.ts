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

  const [entriesRes, withdrawalsRes] = await Promise.all([
    account
      ? adminClient
          .from("ledger_entries")
          .select("direction, amount_satang")
          .eq("account_id", account.id)
      : Promise.resolve({ data: null }),
    supabase
      .from("withdrawal_requests")
      .select("id, amount_satang, fee_satang, status, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  let availableSatang = 0;
  for (const entry of entriesRes.data ?? []) {
    const amt = Number(entry.amount_satang ?? 0);
    availableSatang += entry.direction === "CREDIT" ? amt : -amt;
  }

  return apiSuccess(
    {
      currency: "THB",
      availableSatang,
      withdrawals: withdrawalsRes.data ?? [],
      note: "sandbox_balance_not_real_money",
    },
    200,
    { isMock: true, mode: "sandbox" },
  );
}
