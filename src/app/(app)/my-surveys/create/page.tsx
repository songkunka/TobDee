import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/features/auth/service';
import { CreateSurveyBuilder } from '@/components/surveys/SurveyEditor';

export const dynamic = 'force-dynamic';

export default async function CreateSurveyPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=/my-surveys/create');

  return <CreateSurveyBuilder accountId={ctx.userId} />;
}
