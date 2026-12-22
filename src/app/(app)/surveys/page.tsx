import { responseSandboxEnabled } from '@/modules/surveys/sandbox';
import {
  calculateRespondentCompletion,
  evaluateSelfDeclaredAgeEligibility,
} from '@/modules/profiles/completion';
import {
  criteriaSchema,
  evaluateTargetingMatch,
} from '@/modules/surveys/targeting';
import { redirect } from 'next/navigation';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { getVerifiedViewer } from '@/features/auth/service';
import { LoadError } from '@/components/profile-ui/WorkspaceUI';
import { SurveyList } from './SurveyList';
import { RESEARCH_CATEGORY_OPTIONS } from '@/modules/profiles/options';

export const dynamic = 'force-dynamic';

interface SurveyVersionItem {
  id: string;
  version_number: number;
  consent_content_snapshot: string;
  consent_version: string;
  estimated_minutes: number | null;
  reward_satang_snapshot: number | null;
  status: string;
  target_criteria?:
    | { criteria_json?: unknown }
    | Array<{ criteria_json?: unknown }>
    | null;
}

interface PublishedProjectRow {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  category: string;
  surveys: {
    id: string;
    start_at: string | null;
    end_at: string | null;
    survey_versions: SurveyVersionItem[];
  } | null;
}

function categoryLabel(category: string) {
  return (
    RESEARCH_CATEGORY_OPTIONS.find((item) => item.value === category)?.label ??
    category
  );
}

export default async function UnifiedSurveysPage() {
  const sandbox = responseSandboxEnabled();
  const ctx = await getVerifiedViewer();
  if (!ctx) redirect('/login?next=/surveys');

  const adminClient = createSupabaseAdminClient();
  if (!adminClient) return <LoadError label="แบบสอบถาม" />;
  const [{ data: profile, error: profileError }, { data: projects, error }] = await Promise.all([
    adminClient
      .from('respondent_profiles')
      .select(
        'birth_year, age_confirmed_18_plus, pseudonym_id, display_alias, gender, region, province, education_level, occupations, income_range, interests',
      )
      .eq('user_id', ctx.userId)
      .maybeSingle(),
    adminClient
      .from('research_projects')
      .select(
        'id, owner_id, title, description, category, surveys(id, start_at, end_at, survey_versions(id, version_number, consent_version, consent_content_snapshot, estimated_minutes, reward_satang_snapshot, status, target_criteria(criteria_json)))',
      )
      .eq('status', 'PUBLISHED')
      .eq('surveys.survey_versions.status', 'PUBLISHED')
      .order('published_at', { ascending: false }),
  ]);

  if (error || (sandbox && profileError)) return <LoadError label="แบบสอบถาม" />;
  const age = evaluateSelfDeclaredAgeEligibility(profile?.birth_year, !!profile?.age_confirmed_18_plus);
  const profileComplete = calculateRespondentCompletion(profile ?? {}).percent === 100;
  const now = Date.now();

  const openSurveys = ((projects ?? []) as unknown as PublishedProjectRow[])
    .filter((p) => {
      if (p.owner_id === ctx.userId || !p.surveys) return false;
      if (p.surveys.start_at && Date.parse(p.surveys.start_at) > now) return false;
      if (p.surveys.end_at && Date.parse(p.surveys.end_at) <= now) return false;
      const version = p.surveys.survey_versions
        ?.filter((v) => v.status === 'PUBLISHED')
        .sort((a, b) => b.version_number - a.version_number)[0];
      if (!version) return false;

      // Filter by multi-attribute target criteria against respondent profile.
      const rawTc = Array.isArray(version.target_criteria)
        ? version.target_criteria[0]
        : version.target_criteria;
      const parsed = criteriaSchema.safeParse(rawTc?.criteria_json ?? {});
      if (parsed.success && profileComplete) {
        const match = evaluateTargetingMatch(profile, parsed.data);
        if (!match.eligible) return false;
      }
      return true;
    });

  return (
    <SurveyList
      profileComplete={profileComplete}
      items={openSurveys.map((p) => {
        const version = p.surveys?.survey_versions
          .filter((v) => v.status === 'PUBLISHED')
          .sort((a, b) => b.version_number - a.version_number)[0];
        return {
          trial:
            sandbox && age.eligible && profile?.pseudonym_id && version && p.surveys
              ? { id: p.surveys.id, version: version.id }
              : null,
          id: p.id,
          title: p.title,
          description: p.description,
          category: categoryLabel(p.category),
          minutes: version?.estimated_minutes ?? null,
          reward: version?.reward_satang_snapshot ?? null,
          consent: version?.consent_content_snapshot ?? '',
          consentVersion: version?.consent_version ?? '',
          starts: p.surveys?.start_at ?? null,
          ends: p.surveys?.end_at ?? null,
          own: false,
        };
      })}
    />
  );
}
