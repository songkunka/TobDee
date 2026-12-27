import { runtimePolicy } from '@/lib/env';
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import {
  DEFAULT_SYSTEM_CONFIGS,
  calculateResponseCostSatang,
} from "@/modules/config/pricing";
import { createProjectSchema } from "@/modules/surveys/schemas";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  }

  const { data: projects, error } = await supabase
    .from("research_projects")
    .select(
      "id, title, description, objective, category, researcher_type, institution_name, advisor_name, status, is_first_project, risk_level, requires_ethics_approval, published_at, closed_at, created_at, updated_at",
    )
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess({ projects: projects ?? [] });
}

export async function POST(request: Request) {
  if (!runtimePolicy().sandboxWrites) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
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

  const body: unknown = await request.json().catch(() => null);
  const parsed = createProjectSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { count: existingCount } = await supabase
    .from("research_projects")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", user.id);

  const { data: policy } = await supabase
    .from("ethics_policies")
    .select("requires_ec_irb, is_blocked_in_mvp")
    .eq("category", parsed.data.category)
    .maybeSingle();

  if (policy?.is_blocked_in_mvp) {
    return apiError(ERROR_CODES.ETHICS_REVIEW_REQUIRED, 422, {
      reason: "category_blocked_in_mvp",
      category: parsed.data.category,
    });
  }

  // Read pricing configuration from system_configs (never hard-coded in business logic).
  // Service fee remains 0 until service_fee_charging_enabled is explicitly turned on.
  const { data: configRows } = await supabase
    .from("system_configs")
    .select("key, value_json")
    .in("key", [
      "default_reward_satang",
      "platform_fee_bps",
      "service_fee_charging_enabled",
    ]);

  const configMap = new Map<string, unknown>(
    (configRows ?? []).map((r) => [r.key as string, r.value_json]),
  );
  const rewardSatang = configMap.has("default_reward_satang")
    ? Number(configMap.get("default_reward_satang"))
    : DEFAULT_SYSTEM_CONFIGS.default_reward_satang;
  const serviceFeeChargingEnabled = configMap.has("service_fee_charging_enabled")
    ? Boolean(configMap.get("service_fee_charging_enabled"))
    : DEFAULT_SYSTEM_CONFIGS.service_fee_charging_enabled;
  const configuredFeeBps = configMap.has("platform_fee_bps")
    ? Number(configMap.get("platform_fee_bps"))
    : DEFAULT_SYSTEM_CONFIGS.platform_fee_bps;
  const feeBps = serviceFeeChargingEnabled ? configuredFeeBps : 0;
  const pricing = calculateResponseCostSatang(rewardSatang, feeBps);

  const { data: project, error: projectError } = await adminClient
    .from("research_projects")
    .insert({
      owner_id: user.id,
      title: parsed.data.title,
      description: parsed.data.description,
      objective: parsed.data.objective,
      category: parsed.data.category,
      researcher_type: parsed.data.researcher_type,
      institution_name: parsed.data.institution_name ?? null,
      advisor_name: parsed.data.advisor_name ?? null,
      status: "DRAFT",
      is_first_project: (existingCount ?? 0) === 0,
      requires_ethics_approval: Boolean(policy?.requires_ec_irb),
    })
    .select("id, title, category, status, is_first_project, requires_ethics_approval, created_at")
    .single();

  if (projectError || !project) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const { data: survey, error: surveyError } = await adminClient
    .from("surveys")
    .insert({
      project_id: project.id,
      allow_multiple_responses: parsed.data.allow_multiple_responses,
      max_responses_per_respondent: parsed.data.max_responses_per_respondent,
      response_cooldown_hours: parsed.data.response_cooldown_hours ?? null,
    })
    .select("id, allow_multiple_responses, max_responses_per_respondent")
    .single();

  if (surveyError || !survey) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const { data: version, error: versionError } = await adminClient
    .from("survey_versions")
    .insert({
      survey_id: survey.id,
      version_number: 1,
      status: "DRAFT",
      currency: "THB",
      reward_satang_snapshot: pricing.respondentRewardSatang,
      platform_fee_bps_snapshot: pricing.platformFeeBps,
      platform_fee_satang_snapshot: pricing.platformFeeSatang,
      total_cost_per_response_satang: pricing.totalPerResponseSatang,
      is_locked: false,
    })
    .select(
      "id, version_number, status, reward_satang_snapshot, platform_fee_bps_snapshot, platform_fee_satang_snapshot, total_cost_per_response_satang",
    )
    .single();

  if (versionError || !version) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole: "user",
    action: "project.create",
    entityType: "research_projects",
    entityId: project.id,
    after: { category: project.category, status: project.status, pricing },
  });

  return apiSuccess({ project, survey, version, pricing }, 201);
}
