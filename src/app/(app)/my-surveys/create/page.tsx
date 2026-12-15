import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/features/auth/service';
import { CreatorOnboardingGate } from '@/components/surveys/CreatorOnboardingGate';

export const dynamic = 'force-dynamic';

export default async function CreateSurveyPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=/my-surveys/create');

  return (
    <CreatorOnboardingGate
      initialHasSeenOnboarding={ctx.hasSeenCreatorOnboarding}
    />
  );
}
