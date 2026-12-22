import { redirect } from 'next/navigation';
import { getVerifiedViewer } from '@/features/auth/service';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { categoryLabel } from '@/components/surveys/collector-meta';
import {
  CollectorAnalyticsClient,
  type ProjectAnalyticsSummary,
} from '@/components/surveys/CollectorAnalyticsClient';

export const dynamic = 'force-dynamic';

export default async function CollectorAnalyticsPage() {
  const ctx = await getVerifiedViewer();
  if (!ctx) redirect('/login?next=/my-surveys/analytics');

  const { supabase } = ctx;
  const adminClient = createSupabaseAdminClient();

  const { data: projects } = await supabase
    .from('research_projects')
    .select('id, title, category, status, surveys(id)')
    .eq('owner_id', ctx.userId)
    .order('created_at', { ascending: false });

  const rawProjects = (projects ?? []) as Array<{
    id: string;
    title: string;
    category: string;
    status: string;
    surveys?: { id: string } | Array<{ id: string }> | null;
  }>;

  const surveyIdByProject = new Map<string, string>();
  const surveyIds: string[] = [];
  for (const p of rawProjects) {
    const s = Array.isArray(p.surveys) ? p.surveys[0] : p.surveys;
    if (s?.id) {
      surveyIdByProject.set(p.id, s.id);
      surveyIds.push(s.id);
    }
  }

  const responsesBySurvey = new Map<
    string,
    Array<{ status: string; duration_seconds: number | null }>
  >();
  const quotasBySurvey = new Map<
    string,
    Array<{ target_count: number; completed_count: number }>
  >();
  const flagsBySurvey = new Map<string, number>();

  if (adminClient && surveyIds.length > 0) {
    const [{ data: responses }, { data: versions }, { data: flags }] =
      await Promise.all([
        adminClient
          .from('survey_responses')
          .select('survey_id, status, duration_seconds')
          .in('survey_id', surveyIds)
          .not('submitted_at', 'is', null)
          .not('status', 'in', '(WITHDRAWN,REJECTED_FINAL)'),
        adminClient
          .from('survey_versions')
          .select('id, survey_id, version_number')
          .in('survey_id', surveyIds)
          .order('version_number', { ascending: false }),
        adminClient
          .from('quality_flags')
          .select('id, survey_responses!inner(survey_id)')
          .in('survey_responses.survey_id', surveyIds),
      ]);

    const latestVersionBySurvey = new Map<string, string>();
    const surveyByVersion = new Map<string, string>();
    for (const v of versions ?? []) {
      const sid = String(v.survey_id);
      if (!latestVersionBySurvey.has(sid)) {
        const vid = String(v.id);
        latestVersionBySurvey.set(sid, vid);
        surveyByVersion.set(vid, sid);
      }
    }

    const latestVersionIds = Array.from(latestVersionBySurvey.values());
    const { data: quotas } =
      latestVersionIds.length > 0
        ? await adminClient
            .from('quotas')
            .select('survey_version_id, target_count, completed_count')
            .in('survey_version_id', latestVersionIds)
        : { data: [] };

    for (const r of responses ?? []) {
      const sid = String(r.survey_id);
      const list = responsesBySurvey.get(sid) ?? [];
      list.push({
        status: String(r.status),
        duration_seconds:
          typeof r.duration_seconds === 'number' ? r.duration_seconds : null,
      });
      responsesBySurvey.set(sid, list);
    }

    for (const q of quotas ?? []) {
      const sid = surveyByVersion.get(String(q.survey_version_id));
      if (!sid) continue;
      const list = quotasBySurvey.get(sid) ?? [];
      list.push({
        target_count: Number(q.target_count ?? 0),
        completed_count: Number(q.completed_count ?? 0),
      });
      quotasBySurvey.set(sid, list);
    }

    for (const f of flags ?? []) {
      const rel = f.survey_responses as
        | { survey_id?: string }
        | Array<{ survey_id?: string }>
        | null;
      const sid = Array.isArray(rel) ? rel[0]?.survey_id : rel?.survey_id;
      if (sid) {
        flagsBySurvey.set(sid, (flagsBySurvey.get(sid) ?? 0) + 1);
      }
    }
  }

  const summaries: ProjectAnalyticsSummary[] = rawProjects.map((p) => {
    const sid = surveyIdByProject.get(p.id);
    const resp = sid ? (responsesBySurvey.get(sid) ?? []) : [];
    const qs = sid ? (quotasBySurvey.get(sid) ?? []) : [];
    const flaggedCount = sid ? (flagsBySurvey.get(sid) ?? 0) : 0;

    let durSum = 0;
    let durCount = 0;
    let approved = 0;
    for (const r of resp) {
      if (r.status === 'APPROVED' || r.status === 'PAID') approved += 1;
      if (r.duration_seconds && r.duration_seconds > 0) {
        durSum += r.duration_seconds;
        durCount += 1;
      }
    }

    return {
      id: p.id,
      title: p.title,
      categoryLabel: categoryLabel(p.category),
      status: p.status,
      totalResponses: resp.length,
      approvedResponses: approved,
      flaggedCount,
      averageDurationSeconds: durCount > 0 ? Math.round(durSum / durCount) : 0,
      quotaTarget: qs.reduce((acc, q) => acc + q.target_count, 0),
      quotaFilled: qs.reduce((acc, q) => acc + q.completed_count, 0),
    };
  });

  return <CollectorAnalyticsClient projects={summaries} />;
}
