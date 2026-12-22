import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";

const PAGE_SIZE = 1000;

async function computeAvailableBalanceSatang(
  adminClient: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  userId: string,
): Promise<{ ok: true; availableSatang: number } | { ok: false }> {
  // Prefer SQL-side SUM RPC (zero PostgREST 1,000-row truncation).
  const rpcRes = await adminClient.rpc("get_respondent_available_satang", {
    p_user_id: userId,
  });
  if (!rpcRes.error && rpcRes.data !== null && rpcRes.data !== undefined) {
    return { ok: true, availableSatang: Number(rpcRes.data) };
  }

  // Fallback for pre-migration environments: paginate completely rather than truncating at 1,000 rows.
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

  const [balanceRes, withdrawalsRes] = await Promise.all([
    computeAvailableBalanceSatang(adminClient, user.id),
    supabase
      .from("withdrawal_requests")
      .select("id, amount_satang, fee_satang, status, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (!balanceRes.ok || withdrawalsRes.error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess(
    {
      currency: "THB",
      availableSatang: balanceRes.availableSatang,
      withdrawals: withdrawalsRes.data ?? [],
    },
    200,
  );
}
