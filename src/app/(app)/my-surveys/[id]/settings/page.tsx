import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/features/auth/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { ProjectSectionHeader } from '@/components/surveys/ProjectSectionHeader';
import { ProjectMetadataForm } from '@/components/surveys/ProjectMetadataForm';
import { ProjectSetup } from '@/components/surveys/ProjectSetup';

export const dynamic = 'force-dynamic';

export default async function ProjectSettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect(`/login?next=/my-surveys/${projectId}/settings`);

  const supabase = await createSupabaseServerClient();
  const { data: project } = await supabase
    .from('research_projects')
    .select(
      'id, title, description, objective, category, researcher_type, institution_name, advisor_name, status',
    )
    .eq('id', projectId)
    .eq('owner_id', ctx.userId)
    .maybeSingle();

  if (!project) {
    return (
      <div className="cp-card cp-empty">
        <h3>ไม่พบโครงการหรือคุณไม่มีสิทธิ์เข้าถึง</h3>
        <Link href="/my-surveys" className="cp-btn-primary">
          กลับไปโครงการของฉัน
        </Link>
      </div>
    );
  }

  return (
    <div className="cp-view">
      <ProjectSectionHeader project={project} active="settings" />
      <ProjectMetadataForm project={project} />
      <ProjectSetup key={projectId} projectId={projectId} />
    </div>
  );
}
