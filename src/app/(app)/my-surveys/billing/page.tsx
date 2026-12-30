import { redirect } from 'next/navigation';
import { getVerifiedViewer } from '@/features/auth/service';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { evaluatePaymentGatewayReadiness } from '@/modules/payment/readiness';
import {
  IN_FLIGHT_RESPONSE_STATUSES,
  OPEN_REFUND_REQUEST_STATUSES,
  isMissingRelationError,
  normalizeRefundRequestRow,
} from '@/modules/payment/refunds';
import {
  CollectorBillingClient,
  type CollectorRefundSummaryItem,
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

const OPEN_REFUND_SET = new Set<string>(OPEN_REFUND_REQUEST_STATUSES);

export default async function CollectorBillingPage() {
  const ctx = await getVerifiedViewer();
  if (!ctx) redirect('/login?next=/my-surveys/billing');

  const { supabase } = ctx;
  const adminClient = createSupabaseAdminClient();
  const readiness = evaluatePaymentGatewayReadiness();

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

  const projectIds = rawProjects.map((p) => p.id);
  const projectTitleById = new Map<string, string>(
    rawProjects.map((p) => [p.id, p.title]),
  );

  const surveyIds: string[] = [];
  const surveyIdByProject = new Map<string, string>();
  const projectIdBySurvey = new Map<string, string>();
  for (const p of rawProjects) {
    const s = Array.isArray(p.surveys) ? p.surveys[0] : p.surveys;
    if (s?.id) {
      surveyIdByProject.set(p.id, s.id);
      projectIdBySurvey.set(s.id, p.id);
      surveyIds.push(s.id);
    }
  }

  const quotaTargetBySurvey = new Map<string, number>();
  const inFlightByProject = new Map<string, number>();
  const openRefundByProject = new Map<string, number>();
  let refundRequests: CollectorRefundSummaryItem[] = [];

  if (adminClient && projectIds.length > 0) {
    const [quotasRes, inFlightRes, refundsRes] = await Promise.all([
      surveyIds.length > 0
        ? adminClient
            .from('quotas')
            .select('survey_id, target_count')
            .in('survey_id', surveyIds)
        : Promise.resolve({ data: [], error: null }),
      surveyIds.length > 0
        ? adminClient
            .from('survey_responses')
            .select('survey_id')
            .in('survey_id', surveyIds)
            .in('status', [...IN_FLIGHT_RESPONSE_STATUSES])
        : Promise.resolve({ data: [], error: null }),
      adminClient
        .from('project_refund_requests')
        .select(
          'id, project_id, requester_user_id, amount_satang, status, reason, destination_note, transfer_ref, rejection_reason, decided_by, decided_at, ledger_tx_id, created_at, updated_at',
        )
        .in('project_id', projectIds)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    for (const q of quotasRes.data ?? []) {
      const sid = String(q.survey_id);
      quotaTargetBySurvey.set(
        sid,
        (quotaTargetBySurvey.get(sid) ?? 0) + Number(q.target_count ?? 0),
      );
    }

    for (const r of inFlightRes.data ?? []) {
      const sid = String(r.survey_id);
      const pid = projectIdBySurvey.get(sid);
      if (pid) {
        inFlightByProject.set(pid, (inFlightByProject.get(pid) ?? 0) + 1);
      }
    }

    if (!refundsRes.error) {
      refundRequests = (refundsRes.data ?? []).map((row) => {
        const normalized = normalizeRefundRequestRow(
          row as Record<string, unknown>,
        );
        if (OPEN_REFUND_SET.has(normalized.status)) {
          openRefundByProject.set(
            normalized.projectId,
            (openRefundByProject.get(normalized.projectId) ?? 0) + 1,
          );
        }
        return {
          ...normalized,
          projectTitle:
            projectTitleById.get(normalized.projectId) ?? 'โครงการวิจัย',
        };
      });
    } else if (!isMissingRelationError(refundsRes.error)) {
      refundRequests = [];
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
      inFlightResponseCount: inFlightByProject.get(p.id) ?? 0,
      openRefundCount: openRefundByProject.get(p.id) ?? 0,
    };
  });

  return (
    <CollectorBillingClient
      projects={rows}
      refundRequests={refundRequests}
      paymentReadiness={{
        enabled: readiness.enabled,
        mode: readiness.mode,
        providerLabel: readiness.providerLabel,
        supportedMethods: readiness.supportedMethods,
      }}
    />
  );
}
