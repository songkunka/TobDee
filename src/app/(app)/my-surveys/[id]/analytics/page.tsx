import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/features/auth/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import type { AnalyticsQuestionInput } from '@/modules/surveys/analytics';
import {
  ProjectAnalyticsClient,
  type ProjectAnalyticsResponseItem,
} from '@/components/surveys/ProjectAnalyticsClient';

export const dynamic = 'force-dynamic';

export default async function ProjectAnalyticsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect(`/login?next=/my-surveys/${projectId}/analytics`);

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();

  const { data: project } = await supabase
    .from('research_projects')
    .select('id, title, category, institution_name, status')
    .eq('id', projectId)
    .eq('owner_id', ctx.userId)
    .maybeSingle();

  if (!project) {
    return (
      <div className="cp-card cp-empty">
        <h3>ไม่พบโครงการหรือคุณไม่มีสิทธิ์เข้าถึง</h3>
        <Link href="/my-surveys" className="cp-btn-primary">
          กลับไปแบบสอบถามของฉัน
        </Link>
      </div>
    );
  }

  const { data: survey } = adminClient
    ? await adminClient
        .from('surveys')
        .select('id')
        .eq('project_id', projectId)
        .maybeSingle()
    : { data: null };

  const questions: AnalyticsQuestionInput[] = [];
  const responses: ProjectAnalyticsResponseItem[] = [];
  let quotaTarget = 0;
  let quotaFilled = 0;

  if (survey) {
    const { data: version } = await supabase
      .from('survey_versions')
      .select(
        'id, survey_sections(title, sort_order, questions(id, text, question_type, is_required, is_screening, sort_order, question_options(id, label, value, sort_order)))',
      )
      .eq('survey_id', survey.id)
      .order('version_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    const sections =
      (version?.survey_sections as Array<{
        title: string;
        sort_order: number;
        questions?: Array<{
          id: string;
          text: string;
          question_type: string;
          is_required: boolean;
          is_screening: boolean;
          sort_order: number;
          question_options?: Array<{
            id: string;
            label: string;
            value: string;
            sort_order: number;
          }>;
        }>;
      }> | null) ?? [];

    for (const sec of [...sections].sort((a, b) => a.sort_order - b.sort_order)) {
      const secTitle = sec.title?.trim() || 'คำถามหลัก';
      for (const q of [...(sec.questions ?? [])].sort(
        (a, b) => a.sort_order - b.sort_order,
      )) {
        const sortedOptions = [...(q.question_options ?? [])]
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((opt) => ({
            id: String(opt.id),
            label: String(opt.label),
            value: String(opt.value),
          }));

        questions.push({
          id: String(q.id),
          sectionTitle: secTitle,
          text: String(q.text),
          questionType: String(q.question_type),
          isRequired: Boolean(q.is_required),
          isScreening: Boolean(q.is_screening),
          options: sortedOptions,
        });
      }
    }

    if (adminClient) {
      const versionId = version ? String(version.id) : null;
      const [{ data: rows }, { data: quotas }] = await Promise.all([
        adminClient
          .from('survey_responses')
          .select(
            'id, pseudonym_id, status, duration_seconds, quality_score, quality_flags(reason_code), response_answers(question_id, answer_json)',
          )
          .eq('survey_id', survey.id)
          .not('submitted_at', 'is', null)
          .not('status', 'in', '(WITHDRAWN,REJECTED_FINAL)')
          .order('submitted_at', { ascending: false })
          .limit(1000),
        versionId
          ? adminClient
              .from('quotas')
              .select('target_count, completed_count')
              .eq('survey_version_id', versionId)
          : Promise.resolve({ data: [] }),
      ]);

      for (const q of quotas ?? []) {
        quotaTarget += Number(q.target_count ?? 0);
        quotaFilled += Number(q.completed_count ?? 0);
      }

      // Batch-fetch ONLY non-PII demographic attributes by pseudonym_id.
      // Never query email, name, phone, national ID, KYC docs, or bank details.
      const pseudonyms = Array.from(
        new Set(
          (rows ?? [])
            .map((r) => r.pseudonym_id)
            .filter(
              (pid): pid is string => typeof pid === 'string' && pid.length > 0,
            ),
        ),
      );

      const demoByPseudonym = new Map<
        string,
        {
          gender: string | null;
          region: string | null;
          educationLevel: string | null;
          incomeRange: string | null;
        }
      >();

      if (pseudonyms.length > 0) {
        const { data: demoRows } = await adminClient
          .from('respondent_profiles')
          .select('pseudonym_id, gender, region, education_level, income_range')
          .in('pseudonym_id', pseudonyms);

        for (const d of demoRows ?? []) {
          if (typeof d.pseudonym_id !== 'string' || !d.pseudonym_id) continue;
          demoByPseudonym.set(d.pseudonym_id, {
            gender: typeof d.gender === 'string' ? d.gender : null,
            region: typeof d.region === 'string' ? d.region : null,
            educationLevel:
              typeof d.education_level === 'string' ? d.education_level : null,
            incomeRange:
              typeof d.income_range === 'string' ? d.income_range : null,
          });
        }
      }

      for (const row of rows ?? []) {
        const rawScore = row.quality_score;
        const parsedScore =
          typeof rawScore === 'number'
            ? rawScore
            : typeof rawScore === 'string' && rawScore.trim() !== ''
              ? Number(rawScore)
              : null;

        const demographics =
          typeof row.pseudonym_id === 'string'
            ? demoByPseudonym.get(row.pseudonym_id)
            : undefined;

        responses.push({
          id: String(row.id),
          status: String(row.status),
          durationSeconds:
            typeof row.duration_seconds === 'number'
              ? row.duration_seconds
              : null,
          qualityScore:
            parsedScore !== null && Number.isFinite(parsedScore)
              ? parsedScore
              : null,
          flags: Array.isArray(row.quality_flags)
            ? row.quality_flags.map((f) => String(f.reason_code))
            : [],
          answers: Array.isArray(row.response_answers)
            ? row.response_answers.map((a) => ({
                questionId: String(a.question_id),
                value: a.answer_json,
              }))
            : [],
          demographics,
        });
      }
    }
  }

  return (
    <ProjectAnalyticsClient
      project={project}
      questions={questions}
      responses={responses}
      quotaTarget={quotaTarget}
      quotaFilled={quotaFilled}
    />
  );
}
