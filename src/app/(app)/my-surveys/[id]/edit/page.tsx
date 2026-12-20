import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/features/auth/service';
import { SurveyEditor } from '@/components/surveys/SurveyEditor';

export default async function EditSurveyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=' + encodeURIComponent('/my-surveys/' + id + '/edit'));
  // Editor data is loaded only after the API's owner check.
  return <SurveyEditor key={id} projectId={id} accountId={ctx.userId} />;
}
