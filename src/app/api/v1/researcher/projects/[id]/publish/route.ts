import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { DEFAULT_SYSTEM_CONFIGS } from "@/modules/config/pricing";
import { evaluatePublishGate } from "@/modules/ethics/gate";
import {
  buildProjectReserveEntries,
  postLedgerTransaction,
} from "@/modules/ledger/service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await context.params;
  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  if (!supabase || !adminClient) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  }

  const { data: project } = await supabase
    .from("research_projects")
    .select("id, owner_id, category, status, is_first_project, requires_ethics_approval")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: policy } = await supabase
    .from("ethics_policies")
    .select("category, requires_ec_irb, required_doc_types, is_blocked_in_mvp")
    .eq("category", project.category)
    .maybeSingle();

  if (!policy) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const { data: survey } = await supabase
    .from("surveys")
    .select("id")
    .eq("project_id", projectId)
    .maybeSingle();

  const { data: version } = survey
    ? await supabase
        .from("survey_versions")
        .select("id, consent_content_snapshot, total_cost_per_response_satang")
        .eq("survey_id", survey.id)
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null };

  if (!version) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: sections } = await supabase
    .from("survey_sections")
    .select("id")
    .eq("survey_version_id", version.id);

  const sectionIds = (sections ?? []).map((s) => s.id as string);
  const { count: questionCount } =
    sectionIds.length > 0
      ? await supabase
          .from("questions")
          .select("id", { count: "exact", head: true })
          .in("section_id", sectionIds)
      : { count: 0 };

  const { count: aiEthicsCount } = await supabase
    .from("ai_reviews")
    .select("id", { count: "exact", head: true })
    .eq("survey_version_id", version.id)
    .eq("review_type", "ethics");

  const { data: ethicsReview } = await supabase
    .from("ethics_reviews")
    .select("decision, expiry_date")
    .eq("project_id", projectId)
    .eq("survey_version_id", version.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: adminReview } = await supabase
    .from("admin_project_reviews")
    .select("decision")
    .eq("project_id", projectId)
    .eq("survey_version_id", version.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: quotas } = await supabase
    .from("quotas")
    .select("target_count")
    .eq("survey_version_id", version.id);

  const totalTargetCount = (quotas ?? []).reduce(
    (sum, q) => sum + Number(q.target_count ?? 0),
    0,
  );

  const { data: closedBetaConfig } = await supabase
    .from("system_configs")
    .select("value_json")
    .eq("key", "require_admin_review_all_projects")
    .maybeSingle();

  const requireAdminReviewAllProjects =
    closedBetaConfig !== null
      ? Boolean(closedBetaConfig.value_json)
      : DEFAULT_SYSTEM_CONFIGS.require_admin_review_all_projects;

  const { data: wallet } = await adminClient
    .from("project_wallets")
    .select("available_satang")
    .eq("project_id", projectId)
    .maybeSingle();

  const walletAvailableSatang = Number(wallet?.available_satang ?? 0);

  const gate = evaluatePublishGate({
    surveyVersionId: version.id as string,
    questionCount: questionCount ?? 0,
    hasConsentSnapshot: Boolean(version.consent_content_snapshot?.trim()),
    hasAiEthicsScreeningForCurrentVersion: (aiEthicsCount ?? 0) > 0,
    policy: {
      category: policy.category as string,
      requiresEcIrb: Boolean(policy.requires_ec_irb),
      requiredDocTypes: (policy.required_doc_types ?? []) as string[],
      isBlockedInMvp: Boolean(policy.is_blocked_in_mvp),
    },
    requiresEthicsApproval: Boolean(project.requires_ethics_approval),
    ethicsReviewForCurrentVersion: ethicsReview
      ? {
          decision: ethicsReview.decision as "APPROVED" | "NEEDS_REVISION" | "REJECTED",
          expiryDate: (ethicsReview.expiry_date as string | null) ?? null,
        }
      : null,
    requireAdminReviewAllProjects,
    isFirstProject: Boolean(project.is_first_project),
    adminReviewForCurrentVersion: adminReview
      ? {
          decision: adminReview.decision as
            | "APPROVED_FOR_PLATFORM"
            | "NEEDS_REVISION"
            | "REJECTED",
        }
      : null,
    totalTargetCount,
    totalCostPerResponseSatang: Number(version.total_cost_per_response_satang ?? 0),
    walletAvailableSatang,
  });

  if (!gate.canPublish) {
    return apiError(ERROR_CODES.ETHICS_REVIEW_REQUIRED, 422, {
      requiredFundingSatang: gate.requiredFundingSatang,
      blockers: gate.blockers,
    });
  }

  if (gate.requiredFundingSatang > 0) {
    await postLedgerTransaction(adminClient, {
      idempotencyKey: `reserve:${projectId}:${version.id as string}`,
      txType: "PROJECT_RESERVE",
      referenceType: "survey_versions",
      referenceId: version.id as string,
      mode: "sandbox",
      createdBy: user.id,
      entries: buildProjectReserveEntries(projectId, gate.requiredFundingSatang),
    });
  }

  const nowIso = new Date().toISOString();
  await adminClient
    .from("survey_versions")
    .update({ status: "PUBLISHED", is_locked: true, updated_at: nowIso })
    .eq("id", version.id);

  await adminClient
    .from("research_projects")
    .update({ status: "PUBLISHED", published_at: nowIso, updated_at: nowIso })
    .eq("id", projectId);

  await recordAuditLog({
    actorId: user.id,
    actorRole: "researcher",
    action: "project.publish",
    entityType: "research_projects",
    entityId: projectId,
    after: { status: "PUBLISHED", surveyVersionId: version.id },
  });

  return apiSuccess({
    projectId,
    surveyVersionId: version.id,
    status: "PUBLISHED",
    publishedAt: nowIso,
  });
}
