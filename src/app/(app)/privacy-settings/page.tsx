import { LoadError } from '@/components/profile-ui/WorkspaceUI';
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
  const [requestsRes, userRes, profileRes] = await Promise.all([
    supabase
      .from('erasure_requests')
      .select('id, status, blocking_reasons, created_at')
      .eq('user_id', ctx.userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('users')
      .select(
        'accepted_terms_version, accepted_terms_at, acknowledged_privacy_version, acknowledged_privacy_at',
      )
      .eq('id', ctx.userId)
      .maybeSingle(),
    supabase
      .from('respondent_profiles')
      .select('pseudonym_id')
      .eq('user_id', ctx.userId)
      .maybeSingle(),
  ]);

  if (requestsRes.error) return <LoadError label="ประวัติคำขอ" />;
  const initialRequests: ErasureRequestItem[] = (requestsRes.data ?? []).map((item) => ({
    id: item.id,
    status: item.status,
    blocking_reasons: Array.isArray(item.blocking_reasons) ? item.blocking_reasons : [],
    created_at: item.created_at,
  }));

  return (
    <PrivacySettingsClient
      userEmail={ctx.user.email ?? ''}
      pseudonymId={profileRes.data?.pseudonym_id ?? null}
      consent={{
        termsVersion: userRes.data?.accepted_terms_version ?? null,
        termsAt: userRes.data?.accepted_terms_at ?? null,
        privacyVersion: userRes.data?.acknowledged_privacy_version ?? null,
        privacyAt: userRes.data?.acknowledged_privacy_at ?? null,
      }}
      initialRequests={initialRequests}
    />
  );
}
