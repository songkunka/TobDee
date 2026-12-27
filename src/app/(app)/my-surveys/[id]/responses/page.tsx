import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/features/auth/service';
import { deriveProjectScopedPseudonym } from '@/lib/security/pseudonym';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import {
  ProjectResponsesClient,
  type ProjectResponseItem,
  type QuestionLookupItem,
} from '@/components/surveys/ProjectResponsesClient';

export const dynamic = 'force-dynamic';

export default async function ProjectResponsesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = await params;
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect(`/login?next=/my-surveys/${projectId}/responses`);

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
          กลับไปโครงการของฉัน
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

  const questions: QuestionLookupItem[] = [];
  const responses: ProjectResponseItem[] = [];
  let initialLoadError: string | null = null;

  if (survey) {
    const { data: version } = await supabase
      .from('survey_versions')
      .select(
        'survey_sections(sort_order, questions(id, text, sort_order, question_options(id, label, value)))',
      )
      .eq('survey_id', survey.id)
      .order('version_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    const sections =
      (version?.survey_sections as Array<{
        sort_order: number;
        questions?: Array<{
          id: string;
          text: string;
          sort_order: number;
          question_options?: Array<{ id: string; label: string; value: string }>;
        }>;
      }> | null) ?? [];

    for (const sec of [...sections].sort((a, b) => a.sort_order - b.sort_order)) {
      for (const q of [...(sec.questions ?? [])].sort(
        (a, b) => a.sort_order - b.sort_order,
      )) {
        const optMap: Record<string, string> = {};
        for (const opt of q.question_options ?? []) {
          optMap[opt.id] = opt.label;
          optMap[opt.value] = opt.label;
        }
        questions.push({ id: q.id, text: q.text, options: optMap });
      }
    }

    if (adminClient) {
      const { data: rows, error: responsesError } = await adminClient
        .from('survey_responses')
        .select(
          'id, pseudonym_id, status, duration_seconds, submitted_at, quality_flags(id, reason_code), response_answers(question_id, answer_json)',
        )
        .eq('survey_id', survey.id)
        .not('submitted_at', 'is', null)
        .not('status', 'in', '(WITHDRAWN,REJECTED_FINAL)')
        .order('submitted_at', { ascending: false })
        .limit(500);

      if (responsesError) {
        initialLoadError =
          'ไม่สามารถโหลดรายการคำตอบได้ในขณะนี้ กรุณากดลองใหม่อีกครั้ง';
      } else {
        for (const row of rows ?? []) {
          responses.push({
            id: String(row.id),
            pseudonymId: deriveProjectScopedPseudonym(
              projectId,
              typeof row.pseudonym_id === 'string' ? row.pseudonym_id : null,
            ),
            status: String(row.status),
            durationSeconds:
              typeof row.duration_seconds === 'number' ? row.duration_seconds : null,
            submittedAt: row.submitted_at ? String(row.submitted_at) : null,
            qualityFlags: Array.isArray(row.quality_flags)
              ? row.quality_flags.map((f) => ({
                  id: String(f.id),
                  reasonCode: String(f.reason_code),
                }))
              : [],
            answers: Array.isArray(row.response_answers)
              ? row.response_answers.map((a) => ({
                  questionId: String(a.question_id),
                  value: a.answer_json,
                }))
              : [],
          });
        }
      }
    } else {
      initialLoadError =
        'ระบบไม่สามารถเชื่อมต่อข้อมูลคำตอบได้ชั่วคราว กรุณาลองใหม่อีกครั้ง';
    }
  }

  return (
    <ProjectResponsesClient
      project={project}
      questions={questions}
      responses={responses}
      initialLoadError={initialLoadError}
    />
  );
}
