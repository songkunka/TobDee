import { redirect } from 'next/navigation';
import { getVerifiedViewer } from '@/features/auth/service';
import {
  PrivacySettingsClient,
  type ErasureRequestItem,
} from '@/components/privacy/PrivacySettingsClient';

export const dynamic = 'force-dynamic';

export default async function RespondentPrivacyPage() {
  const ctx = await getVerifiedViewer();
  if (!ctx) redirect('/login?next=/privacy-settings');

  const { supabase } = ctx;
  const { data } = await supabase
    .from('erasure_requests')
    .select('id, status, created_at')
    .eq('user_id', ctx.userId)
    .order('created_at', { ascending: false });

  const initialRequests: ErasureRequestItem[] = data ?? [];

  return <PrivacySettingsClient initialRequests={initialRequests} />;
}
