import { redirect } from 'next/navigation';
import { getAuthUser } from '@/features/auth/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { LoadError } from '@/components/profile-ui/WorkspaceUI';
import { WalletClient } from '@/components/wallet/WalletClient';

export const dynamic = 'force-dynamic';

export default async function UnifiedWalletPage() {
  const user = await getAuthUser();
  if (!user) redirect('/login?next=/wallet');

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();

  let availableSatang = 0;

  const [withdrawalsRes, accountRes] = await Promise.all([
    supabase
      .from('withdrawal_requests')
      .select('id, amount_satang, fee_satang, status, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20),
    adminClient
      ? adminClient
          .from('ledger_accounts')
          .select('id')
          .eq('account_type', 'respondent_available')
          .eq('owner_type', 'user')
          .eq('owner_id', user.id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (withdrawalsRes.error || accountRes.error) {
    return <LoadError label="ข้อมูลรางวัล" />;
  }

  if (adminClient && accountRes.data) {
    const entriesRes = await adminClient
      .from('ledger_entries')
      .select('direction, amount_satang')
      .eq('account_id', accountRes.data.id);

    if (entriesRes.error) {
      return <LoadError label="ข้อมูลรางวัล" />;
    }

    for (const entry of entriesRes.data ?? []) {
      const amt = Number(entry.amount_satang ?? 0);
      availableSatang += entry.direction === 'CREDIT' ? amt : -amt;
    }
  }

  return (
    <WalletClient
      initialWallet={{
        currency: 'THB',
        availableSatang,
        withdrawals: withdrawalsRes.data ?? [],
        note: 'sandbox_balance_not_real_money',
      }}
    />
  );
}
