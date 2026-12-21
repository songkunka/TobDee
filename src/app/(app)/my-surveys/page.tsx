import { redirect } from 'next/navigation';
import { getVerifiedViewer } from '@/features/auth/service';
import { RESEARCH_CATEGORY_OPTIONS } from '@/modules/profiles/options';
import {
  MySurveysClient,
  type MySurveyProjectItem,
} from '@/components/surveys/MySurveysClient';

export const dynamic = 'force-dynamic';

interface SurveyVersionSummary {
  version_number: number;
  estimated_minutes: number | null;
  reward_satang_snapshot: number | null;
}

interface RawProjectRow {
  id: string;
  title: string;
  description: string | null;
  category: string;
  institution_name: string | null;
  status: string;
  created_at: string;
  surveys?:
    | { survey_versions?: SurveyVersionSummary[] | null }
    | Array<{ survey_versions?: SurveyVersionSummary[] | null }>
    | null;
}

function categoryLabel(category: string) {
  return (
    RESEARCH_CATEGORY_OPTIONS.find((item) => item.value === category)?.label ??
    category
  );
}

export default async function MySurveysPage() {
  const ctx = await getVerifiedViewer();
  if (!ctx) redirect('/login?next=/my-surveys');

  const { supabase } = ctx;

  const { data: projects } = await supabase
    .from('research_projects')
    .select(
      'id, title, description, category, institution_name, status, created_at, surveys(survey_versions(version_number, estimated_minutes, reward_satang_snapshot))',
    )
    .eq('owner_id', ctx.userId)
    .order('created_at', { ascending: false });

  const items: MySurveyProjectItem[] = ((projects ?? []) as unknown as RawProjectRow[]).map((p) => {
    const survey = Array.isArray(p.surveys) ? p.surveys[0] : p.surveys;
    const versions = survey?.survey_versions ?? [];
    const latest = [...versions].sort((a, b) => b.version_number - a.version_number)[0];
    return {
      id: p.id,
      title: p.title,
      description: p.description,
      category: p.category,
      categoryLabel: categoryLabel(p.category),
      institutionName: p.institution_name,
      status: p.status,
      createdAt: p.created_at,
      rewardSatang: latest?.reward_satang_snapshot ?? null,
      estimatedMinutes: latest?.estimated_minutes ?? null,
    };
  });

  return <MySurveysClient projects={items} />;
}
