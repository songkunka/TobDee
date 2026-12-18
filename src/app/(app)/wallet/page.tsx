import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/features/auth/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { WalletClient } from '@/components/wallet/WalletClient';

export const dynamic = 'force-dynamic';

export default async function UnifiedWalletPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=/wallet');

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();

  let availableSatang = 0;
  let withdrawals: Array<{
    id: string;
    amount_satang: number;
    fee_satang: number;
    status: string;
    created_at: string;
  }> = [];

  if (adminClient) {
    const { data: account } = await adminClient
      .from('ledger_accounts')
      .select('id')
      .eq('account_type', 'respondent_available')
      .eq('owner_type', 'user')
      .eq('owner_id', ctx.userId)
      .maybeSingle();

    const [entriesRes, withdrawalsRes] = await Promise.all([
      account
        ? adminClient
            .from('ledger_entries')
            .select('direction, amount_satang')
            .eq('account_id', account.id)
        : Promise.resolve({ data: null }),
      supabase
        .from('withdrawal_requests')
        .select('id, amount_satang, fee_satang, status, created_at')
        .eq('user_id', ctx.userId)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    for (const entry of entriesRes.data ?? []) {
      const amt = Number(entry.amount_satang ?? 0);
      availableSatang += entry.direction === 'CREDIT' ? amt : -amt;
    }

    withdrawals = withdrawalsRes.data ?? [];
  } else {
    const { data: withdrawalsData } = await supabase
      .from('withdrawal_requests')
      .select('id, amount_satang, fee_satang, status, created_at')
      .eq('user_id', ctx.userId)
      .order('created_at', { ascending: false })
      .limit(20);
    withdrawals = withdrawalsData ?? [];
  }

  return (
    <WalletClient
      initialWallet={{
        currency: 'THB',
        availableSatang,
        withdrawals,
        note: 'sandbox_balance_not_real_money',
      }}
    />
  );
}
