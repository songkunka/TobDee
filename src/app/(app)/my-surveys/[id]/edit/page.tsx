import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/features/auth/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { SurveyEditor } from '@/components/surveys/SurveyEditor';

export const dynamic = 'force-dynamic';

export default async function EditSurveyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=' + encodeURIComponent('/my-surveys/' + id + '/edit'));

  const supabase = await createSupabaseServerClient();
  const { data: project } = await supabase
    .from('research_projects')
    .select('description, status')
    .eq('id', id)
    .eq('owner_id', ctx.userId)
    .maybeSingle();

  // Editor data is loaded only after the API's owner check.
  return (
    <SurveyEditor
      key={id}
      projectId={id}
      accountId={ctx.userId}
      initialDescription={project?.description ?? ''}
      projectStatus={project?.status ?? 'DRAFT'}
    />
  );
}
