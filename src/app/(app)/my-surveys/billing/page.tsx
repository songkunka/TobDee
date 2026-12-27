import { redirect } from 'next/navigation';
import { getVerifiedViewer } from '@/features/auth/service';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import {
  CollectorBillingClient,
  type ProjectBudgetRow,
} from '@/components/surveys/CollectorBillingClient';

export const dynamic = 'force-dynamic';

interface VersionRow {
  version_number: number;
  reward_satang_snapshot: number | null;
  platform_fee_satang_snapshot: number | null;
  platform_fee_bps_snapshot: number | null;
  total_cost_per_response_satang: number | null;
}

export default async function CollectorBillingPage() {
  const ctx = await getVerifiedViewer();
  if (!ctx) redirect('/login?next=/my-surveys/billing');

  const { supabase } = ctx;
  const adminClient = createSupabaseAdminClient();

  const { data: projects } = await supabase
    .from('research_projects')
    .select(
      'id, title, status, project_wallets(available_satang, reserved_satang), surveys(id, survey_versions(version_number, reward_satang_snapshot, platform_fee_satang_snapshot, platform_fee_bps_snapshot, total_cost_per_response_satang))',
    )
    .eq('owner_id', ctx.userId)
    .order('created_at', { ascending: false });

  const rawProjects = (projects ?? []) as Array<{
    id: string;
    title: string;
    status: string;
    project_wallets?:
      | { available_satang?: number; reserved_satang?: number }
      | Array<{ available_satang?: number; reserved_satang?: number }>
      | null;
    surveys?:
      | { id: string; survey_versions?: VersionRow[] | null }
      | Array<{ id: string; survey_versions?: VersionRow[] | null }>
      | null;
  }>;

  const surveyIds: string[] = [];
  const surveyIdByProject = new Map<string, string>();
  for (const p of rawProjects) {
    const s = Array.isArray(p.surveys) ? p.surveys[0] : p.surveys;
    if (s?.id) {
      surveyIdByProject.set(p.id, s.id);
      surveyIds.push(s.id);
    }
  }

  const quotaTargetBySurvey = new Map<string, number>();
  if (adminClient && surveyIds.length > 0) {
    const { data: quotas } = await adminClient
      .from('quotas')
      .select('survey_id, target_count')
      .in('survey_id', surveyIds);
    for (const q of quotas ?? []) {
      const sid = String(q.survey_id);
      quotaTargetBySurvey.set(
        sid,
        (quotaTargetBySurvey.get(sid) ?? 0) + Number(q.target_count ?? 0),
      );
    }
  }

  const rows: ProjectBudgetRow[] = rawProjects.map((p) => {
    const wallet = Array.isArray(p.project_wallets)
      ? p.project_wallets[0]
      : p.project_wallets;
    const survey = Array.isArray(p.surveys) ? p.surveys[0] : p.surveys;
    const latest = [...(survey?.survey_versions ?? [])].sort(
      (a, b) => b.version_number - a.version_number,
    )[0];
    const sid = surveyIdByProject.get(p.id);
    const quotaTarget = sid ? (quotaTargetBySurvey.get(sid) ?? 0) : 0;
    const rewardSatang = Number(latest?.reward_satang_snapshot ?? 0);
    const feeSatang = Number(latest?.platform_fee_satang_snapshot ?? 0);
    const feeBps = Number(latest?.platform_fee_bps_snapshot ?? 0);
    const totalPerResponseSatang = Number(
      latest?.total_cost_per_response_satang ?? rewardSatang + feeSatang,
    );

    return {
      id: p.id,
      title: p.title,
      status: p.status,
      availableSatang: Number(wallet?.available_satang ?? 0),
      reservedSatang: Number(wallet?.reserved_satang ?? 0),
      rewardSatang,
      feeSatang,
      feeBps,
      totalPerResponseSatang,
      quotaTarget,
      requiredSatang: totalPerResponseSatang * quotaTarget,
    };
  });

  return <CollectorBillingClient projects={rows} />;
}
