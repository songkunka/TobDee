import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { DEFAULT_SYSTEM_CONFIGS } from "@/modules/config/pricing";
import { evaluatePublishGate } from "@/modules/ethics/gate";
import { publicationSandbox } from '@/modules/surveys/sandbox';
import { criteriaSchema, type Publication } from '@/modules/surveys/publication';

async function handle(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (request.method !== 'GET' && !publicationSandbox()) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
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
    .select("id, owner_id, category, status, published_at, is_first_project, requires_ethics_approval")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle().throwOnError();

  if (project?.owner_id !== user.id) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  // Batch 1: independent project-level lookups in parallel.
  const [
    { data: policy },
    { data: survey },
    { data: configRows },
    { data: wallet },
  ] = await Promise.all([
    adminClient
      .from("ethics_policies")
      .select("category, requires_ec_irb, required_doc_types, is_blocked_in_mvp")
      .eq("category", project.category)
      .maybeSingle()
      .throwOnError(),
    adminClient
      .from("surveys")
      .select("id")
      .eq("project_id", projectId)
      .maybeSingle()
      .throwOnError(),
    adminClient
      .from("system_configs")
      .select("key, value_json")
      .in("key", ["require_admin_review_all_projects", "service_fee_charging_enabled"])
      .throwOnError(),
    adminClient
      .from("project_wallets")
      .select("available_satang,reserved_satang")
      .eq("project_id", projectId)
      .maybeSingle()
      .throwOnError(),
  ]);

  if (!policy) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const { data: version } = survey
    ? await adminClient
        .from("survey_versions")
        .select("id, version_number,status,is_locked,updated_at,estimated_minutes,reward_satang_snapshot,platform_fee_bps_snapshot,platform_fee_satang_snapshot, consent_content_snapshot, total_cost_per_response_satang")
        .eq("survey_id", survey.id)
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle()
        .throwOnError()
    : { data: null };

  if (!version) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  // Batch 2: independent version-level lookups in parallel.
  const [
    { data: sections },
    { count: aiEthicsCount },
    { data: ethicsReview },
    { data: adminReview },
    { data: quotas },
    { data: targeting },
    { data: rows },
  ] = await Promise.all([
    adminClient
      .from("survey_sections")
      .select("id")
      .eq("survey_version_id", version.id)
      .throwOnError(),
    adminClient
      .from("ai_reviews")
      .select("id", { count: "exact", head: true })
      .eq("survey_version_id", version.id)
      .eq("project_id", projectId)
      .eq("is_mock", true)
      .eq("review_type", "ethics")
      .eq("status", "COMPLETED")
      .throwOnError(),
    adminClient
      .from("ethics_reviews")
      .select("decision, expiry_date, reviewer_id")
      .eq("project_id", projectId)
      .eq("survey_version_id", version.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .throwOnError(),
    adminClient
      .from("admin_project_reviews")
      .select("decision, admin_id")
      .eq("project_id", projectId)
      .eq("survey_version_id", version.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .throwOnError(),
    adminClient
      .from("quotas")
      .select("target_count,label,criteria_json,reserved_count,completed_count")
      .eq("survey_version_id", version.id)
      .throwOnError(),
    adminClient
      .from("target_criteria")
      .select("criteria_json")
      .eq("survey_version_id", version.id)
      .maybeSingle()
      .throwOnError(),
    adminClient
      .from("ethics_documents")
      .select("doc_type,status,expiry_date")
      .eq("project_id", projectId)
      .eq("approved_version_id", version.id)
      .order("created_at", { ascending: false })
      .throwOnError(),
  ]);

  const sectionIds = (sections ?? []).map((s) => s.id as string);
  const documents = ((policy.required_doc_types ?? []) as string[]).map((type) => {
    const row = rows?.find((d) => d.doc_type === type);
    return {
      type,
      status:
        row?.expiry_date && Date.parse(row.expiry_date) <= Date.now()
          ? "EXPIRED"
          : row?.status ?? "MISSING",
    };
  });
  const sandbox = publicationSandbox();

  // Batch 3: question count + optional storage bucket check in parallel.
  const [{ count: questionCount }, storageReady] = await Promise.all([
    sectionIds.length > 0
      ? adminClient
          .from("questions")
          .select("id", { count: "exact", head: true })
          .in("section_id", sectionIds)
          .throwOnError()
      : Promise.resolve({ count: 0 }),
    request.method === "GET" && sandbox && documents.length > 0
      ? (async () => {
          try {
            const bucket = await adminClient.storage.getBucket("ethics-docs");
            return bucket.data?.public === false;
          } catch {
            return false;
          }
        })()
      : Promise.resolve(false),
  ]);

  const totalTargetCount = (quotas ?? []).reduce(
    (sum, q) => sum + Number(q.target_count ?? 0),
    0,
  );

  const configMap = new Map<string, unknown>(
    Array.isArray(configRows)
      ? configRows.map((row) => [String(row.key), row.value_json])
      : [],
  );
  const requireAdminReviewAllProjects = configMap.has("require_admin_review_all_projects")
    ? Boolean(configMap.get("require_admin_review_all_projects"))
    : DEFAULT_SYSTEM_CONFIGS.require_admin_review_all_projects;
  const serviceFeeChargingEnabled = configMap.has("service_fee_charging_enabled")
    ? Boolean(configMap.get("service_fee_charging_enabled"))
    : false;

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
    ethicsReviewForCurrentVersion: ethicsReview && ethicsReview.reviewer_id !== user.id
      ? {
          decision: ethicsReview.decision as "APPROVED" | "NEEDS_REVISION" | "REJECTED",
          expiryDate: (ethicsReview.expiry_date as string | null) ?? null,
        }
      : null,
    requireAdminReviewAllProjects,
    isFirstProject: Boolean(project.is_first_project),
    adminReviewForCurrentVersion: adminReview && adminReview.admin_id !== user.id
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

  const parsed = criteriaSchema.safeParse(targeting?.criteria_json ?? {});
  const supported =
    parsed.success &&
    (quotas?.length ?? 0) <= 1 &&
    !quotas?.some((q) => Object.keys(q.criteria_json).length);
  const blockers: string[] = gate.blockers.map((b) => b.code);
  if (documents.some((d) => d.status !== "VERIFIED")) blockers.push("DOCUMENTS");
  if (!supported) blockers.push("UNSUPPORTED");
  const locked =
    version.is_locked ||
    version.status !== "DRAFT" ||
    !!project.published_at ||
    ![
      "DRAFT",
      "AI_SCREENING",
      "NEEDS_ETHICS_REVIEW",
      "WAITING_FOR_DOCUMENTS",
      "DOCUMENT_REVIEW",
      "ADMIN_REVIEW",
      "NEEDS_REVISION",
      "FUNDING_REQUIRED",
      "READY_TO_PUBLISH",
    ].includes(project.status);
  if (locked) blockers.push("LOCKED");
  if (["ADMIN_REVIEW", "DOCUMENT_REVIEW"].includes(project.status)) blockers.push("IN_REVIEW");
  const ethicsRequired = Boolean(project.requires_ethics_approval || policy.requires_ec_irb);
  const needsEthics = blockers.some((b) => b.startsWith("ETHICS_") || b === "DOCUMENTS");
  const review = needsEthics
    ? "DOCUMENT_REVIEW"
    : blockers.includes("ADMIN_REVIEW_REQUIRED")
      ? "ADMIN_REVIEW"
      : null;
  const canSubmit =
    !!review &&
    project.status !== review &&
    documents.every((d) => ["VERIFIED", "UPLOADED"].includes(d.status)) &&
    blockers.every(
      (b) =>
        b.startsWith("ETHICS_") ||
        ["DOCUMENTS", "ADMIN_REVIEW_REQUIRED", "INSUFFICIENT_PROJECT_FUNDING"].includes(b),
    );
  if (request.method === "GET") {
    const data: Publication = {
      versionId: version.id,
      updatedAt: version.updated_at,
      versionNumber: version.version_number,
      projectStatus: project.status,
      locked,
      sandbox,
      questionCount: questionCount ?? 0,
      minutes: version.estimated_minutes,
      reward: Number(version.reward_satang_snapshot),
      fee: Number(version.platform_fee_satang_snapshot),
      bps: version.platform_fee_bps_snapshot,
      target: totalTargetCount,
      criteria: parsed.data ?? {},
      quotaLabel: quotas?.[0]?.label ?? "กลุ่มเป้าหมาย",
      completed: quotas?.reduce((n, q) => n + q.completed_count, 0) ?? 0,
      versionPublished: version.status === "PUBLISHED",
      reserved: Number(wallet?.reserved_satang ?? 0),
      supported,
      available: walletAvailableSatang,
      required: gate.requiredFundingSatang,
      blockers,
      documents,
      ethicsRequired,
      screened: (aiEthicsCount ?? 0) > 0,
      storageReady,
      canSubmit,
      settingsFrozen: !!adminReview || !!ethicsReview || !!rows?.length || (aiEthicsCount ?? 0) > 0,
      serviceFeeChargingEnabled,
    };
    const response = apiSuccess(data, 200, { mode: "sandbox", isMock: true });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  if (!sandbox) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED,503);
  const input = await request.json().catch(()=>null);
  if (input?.versionId !== version.id || input.updatedAt !== version.updated_at ||
      input.required !== gate.requiredFundingSatang || !['review','publish'].includes(input.action))
    return apiError(ERROR_CODES.VALIDATION_FAILED,409);
  const submit = input.action === 'review';
  if (submit ? !canSubmit : blockers.length>0)
    return apiError(ERROR_CODES.ETHICS_REVIEW_REQUIRED,422,{blockers});
  const status = submit ? review : 'PUBLISHED';
  const {data,error} = await adminClient.rpc('publish_sandbox_survey',{
    p_project:projectId,p_actor:user.id,p_version:version.id,p_updated:version.updated_at,
    p_required:gate.requiredFundingSatang,p_status:status,p_previous:project.status,
  });
  if (error || data !== status) return apiError(ERROR_CODES.VALIDATION_FAILED,409);
  await recordAuditLog({actorId:user.id,actorRole:'user',action:submit?'project.submit_review':'project.publish',
    entityType:'research_projects',entityId:projectId,after:{status,surveyVersionId:version.id,mode:'sandbox'}});
  return apiSuccess({status},200,{mode:'sandbox',isMock:true});
}

async function route(request:Request, context:{params:Promise<{id:string}>}) {
  try { return await handle(request,context); }
  catch { return apiError(ERROR_CODES.INTERNAL_ERROR,500); }
}
export { route as GET, route as POST };
