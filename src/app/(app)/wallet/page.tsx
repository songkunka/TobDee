import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LoadError } from '@/components/profile-ui/WorkspaceUI';
import { WalletClient } from '@/components/wallet/WalletClient';
import { getVerifiedViewer } from '@/features/auth/service';
import { runtimePolicy } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { DEFAULT_SYSTEM_CONFIGS } from '@/modules/config/pricing';
import { computeWalletBalances } from '@/modules/wallet/balances';
import {
  evaluateWithdrawalReadiness,
  parseWithdrawalPayoutMode,
} from '@/modules/wallet/withdrawals';

export const dynamic = 'force-dynamic';

export default async function UnifiedWalletPage() {
  const ctx = await getVerifiedViewer();
  if (!ctx) redirect('/login?next=/wallet');

  const { supabase, userId } = ctx;
  const adminClient = createSupabaseAdminClient();

  async function readRecentCredits() {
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
      .select('id, amount_satang, created_at')
      .eq('account_id', account.id)
      .eq('direction', 'CREDIT')
      .order('created_at', { ascending: false })
      .limit(20);
    if (entries.error) return null;
    return entries.data ?? [];
  }

  if (!adminClient) return <LoadError label="กระเป๋าเงิน" />;

  const [balanceRes, credits, history, configRes] = await Promise.all([
    computeWalletBalances(adminClient, userId),
    readRecentCredits(),
    supabase
      .from('withdrawal_requests')
      .select('id, amount_satang, fee_satang, status, failure_reason, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
    adminClient
      .from('system_configs')
      .select('key, value_json')
      .in('key', [
        'withdrawal_payout_mode',
        'min_withdrawal_satang',
        'withdrawal_fee_satang',
        'service_fee_charging_enabled',
      ]),
  ]);

  if (!balanceRes.ok || !credits || history.error) {
    return <LoadError label="กระเป๋าเงิน" />;
  }

  const cfgMap = new Map<string, unknown>(
    (configRes.data ?? []).map((r) => [String(r.key), r.value_json]),
  );
  const mode = parseWithdrawalPayoutMode(
    cfgMap.get('withdrawal_payout_mode') ?? DEFAULT_SYSTEM_CONFIGS.withdrawal_payout_mode,
  );
  const minWithdrawalSatang = cfgMap.has('min_withdrawal_satang')
    ? Number(cfgMap.get('min_withdrawal_satang'))
    : DEFAULT_SYSTEM_CONFIGS.min_withdrawal_satang;
  const chargingEnabled = cfgMap.has('service_fee_charging_enabled')
    ? Boolean(cfgMap.get('service_fee_charging_enabled'))
    : DEFAULT_SYSTEM_CONFIGS.service_fee_charging_enabled;
  const withdrawalFeeSatang = chargingEnabled
    ? Number(cfgMap.get('withdrawal_fee_satang') ?? DEFAULT_SYSTEM_CONFIGS.withdrawal_fee_satang)
    : 0;

  const rt = runtimePolicy();
  const withdrawalPolicy = evaluateWithdrawalReadiness({
    mode,
    liveServices: rt.liveServices,
    accountWritesAllowed: rt.accountWrites && (rt.sandboxWrites || rt.liveServices),
    minWithdrawalSatang,
    withdrawalFeeSatang,
  });

  return (
    <div className="space-y-4">
      <WalletClient
        key={userId}
        userId={userId}
        availableSatang={balanceRes.balances.availableSatang}
        pendingWithdrawalSatang={balanceRes.balances.pendingWithdrawalSatang}
        heldSatang={balanceRes.balances.heldSatang}
        withdrawalFeeSatang={withdrawalPolicy.withdrawalFeeSatang}
        withdrawalPolicy={withdrawalPolicy}
        credits={credits}
        withdrawals={history.data ?? []}
      />
      <Link href="/refund" className="td-link">นโยบายการคืนเงิน</Link>
    </div>
  );
}
