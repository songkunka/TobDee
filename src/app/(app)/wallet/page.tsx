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

  async function readLedger() {
    if (!adminClient) return null;
    const { data: account, error } = await adminClient
      .from('ledger_accounts')
      .select('id')
      .eq('account_type', 'respondent_available')
      .eq('owner_type', 'user')
      .eq('owner_id', userId)
      .maybeSingle();
    if (error) return null;
    if (!account) return [];

    const entries = await adminClient
      .from('ledger_entries')
      .select('id, direction, amount_satang, created_at', { count: 'exact' })
      .eq('account_id', account.id)
      .order('created_at', { ascending: false });
    if (entries.error || (entries.count != null && entries.count !== entries.data.length)) return null;
    return entries.data;
  }

  const [entries, history] = await Promise.all([
    readLedger(),
    supabase
      .from('withdrawal_requests')
      .select('id, amount_satang, fee_satang, status, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  if (!entries || history.error) return <LoadError label="กระเป๋าเงิน" />;
  const balance = entries.reduce((sum, entry) =>
    sum + Number(entry.amount_satang) * (entry.direction === 'CREDIT' ? 1 : -1), 0);

  return (
    <div className="space-y-4">
      <WalletClient
        key={userId}
        userId={userId}
        availableSatang={balance}
        credits={entries.filter(entry => entry.direction === 'CREDIT').slice(0, 20)}
        withdrawals={history.data ?? []}
      />
      <Link href="/refund" className="td-link">ยอดทดลองและนโยบายการคืนเงิน</Link>
    </div>
  );
}
