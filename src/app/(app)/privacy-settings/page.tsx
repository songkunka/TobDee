import { redirect } from 'next/navigation';
import { getAuthUser } from '@/features/auth/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  PrivacySettingsClient,
  type ErasureRequestItem,
} from '@/components/privacy/PrivacySettingsClient';

export const dynamic = 'force-dynamic';

export default async function RespondentPrivacyPage() {
  const user = await getAuthUser();
  if (!user) redirect('/login?next=/privacy-settings');

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('erasure_requests')
    .select('id, status, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  const initialRequests: ErasureRequestItem[] = data ?? [];

  return <PrivacySettingsClient initialRequests={initialRequests} />;
}
