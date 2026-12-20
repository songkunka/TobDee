import Link from 'next/link';
import { LoadError } from '@/components/profile-ui/WorkspaceUI';
import { redirect } from 'next/navigation';
import { getVerifiedViewer } from '@/features/auth/service';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { WalletClient } from '@/components/wallet/WalletClient';

export const dynamic = 'force-dynamic';

export default async function UnifiedWalletPage() {
  const ctx = await getVerifiedViewer();
  if (!ctx) redirect('/login?next=/wallet');

  const { supabase, userId } = ctx;
  const adminClient = createSupabaseAdminClient();

  async function readBalance() {
    if (!adminClient) return 0;
    const { data: account, error } = await adminClient
      .from('ledger_accounts')
      .select('id')
      .eq('account_type', 'respondent_available')
      .eq('owner_type', 'user')
      .eq('owner_id', userId)
      .maybeSingle();
    if (error) return null;
    if (!account) return 0;

    const entries = await adminClient
      .from('ledger_entries')
      .select('direction, amount_satang')
      .eq('account_id', account.id);
    if (entries.error) return null;
    return entries.data.reduce((sum, entry) => {
      const amount = Number(entry.amount_satang ?? 0);
      return sum + (entry.direction === 'CREDIT' ? amount : -amount);
    }, 0);
  }

  const [balance, history] = await Promise.all([
    readBalance(),
    supabase
      .from('withdrawal_requests')
      .select('id, amount_satang, fee_satang, status, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  if (balance === null || history.error) return <LoadError label="กระเป๋าเงิน" />;

  return (
    <div className="space-y-4">
      <WalletClient
        initialWallet={{
          currency: 'THB',
          availableSatang: balance,
          withdrawals: history.data ?? [],
          note: 'sandbox_balance_not_real_money',
        }}
      />
      <Link href="/refund" className="td-link">ยอดทดลองและนโยบายการคืนเงิน</Link>
    </div>
  );
}
