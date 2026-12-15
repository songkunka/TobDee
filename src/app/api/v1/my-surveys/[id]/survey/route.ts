import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { createSupabaseServerClient } from "@/lib/supabase/v1";
import {
  DEFAULT_SYSTEM_CONFIGS,
  calculateResponseCostSatang,
} from "@/modules/config/pricing";
import { surveyDraftUpdateSchema } from "@/modules/surveys/schemas";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await context.params;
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

  const body: unknown = await request.json().catch(() => null);
  const parsed = surveyDraftUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: project } = await supabase
    .from("research_projects")
    .select("id, owner_id")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: survey } = await supabase
    .from("surveys")
    .select("id")
    .eq("project_id", projectId)
    .maybeSingle();

  if (!survey) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: latestVersion } = await supabase
    .from("survey_versions")
    .select("id, version_number, is_locked, reward_satang_snapshot")
    .eq("survey_id", survey.id)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: configRows } = await supabase
    .from("system_configs")
    .select("key, value_json")
    .in("key", ["default_reward_satang", "platform_fee_bps"]);

  const configMap = new Map(
    (configRows ?? []).map((r) => [r.key as string, Number(r.value_json)]),
  );
  const feeBps =
    configMap.get("platform_fee_bps") ?? DEFAULT_SYSTEM_CONFIGS.platform_fee_bps;
  const rewardSatang =
    parsed.data.reward_satang ??
    latestVersion?.reward_satang_snapshot ??
    configMap.get("default_reward_satang") ??
    DEFAULT_SYSTEM_CONFIGS.default_reward_satang;

  const pricing = calculateResponseCostSatang(Number(rewardSatang), feeBps);

  // Never mutate a locked/published survey version in place — create a new draft version.
  let targetVersionId: string;
  let targetVersionNumber: number;

  if (!latestVersion || latestVersion.is_locked) {
    targetVersionNumber = (latestVersion?.version_number ?? 0) + 1;
    const { data: createdVersion, error: createErr } = await supabase
      .from("survey_versions")
      .insert({
        survey_id: survey.id,
        version_number: targetVersionNumber,
        status: "DRAFT",
        consent_version: parsed.data.consent_version,
        consent_content_snapshot: parsed.data.consent_content_snapshot,
        estimated_minutes: parsed.data.estimated_minutes,
        currency: "THB",
        reward_satang_snapshot: pricing.respondentRewardSatang,
        platform_fee_bps_snapshot: pricing.platformFeeBps,
        platform_fee_satang_snapshot: pricing.platformFeeSatang,
        total_cost_per_response_satang: pricing.totalPerResponseSatang,
        is_locked: false,
      })
      .select("id")
      .single();

    if (createErr || !createdVersion) {
      return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
    }
    targetVersionId = createdVersion.id as string;
  } else {
    targetVersionId = latestVersion.id as string;
    targetVersionNumber = latestVersion.version_number as number;
    const { error: updateErr } = await supabase
      .from("survey_versions")
      .update({
        consent_version: parsed.data.consent_version,
        consent_content_snapshot: parsed.data.consent_content_snapshot,
        estimated_minutes: parsed.data.estimated_minutes,
        reward_satang_snapshot: pricing.respondentRewardSatang,
        platform_fee_bps_snapshot: pricing.platformFeeBps,
        platform_fee_satang_snapshot: pricing.platformFeeSatang,
        total_cost_per_response_satang: pricing.totalPerResponseSatang,
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetVersionId)
      .eq("is_locked", false);

    if (updateErr) {
      return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
    }

    await supabase
      .from("survey_sections")
      .delete()
      .eq("survey_version_id", targetVersionId);
  }

  for (const section of parsed.data.sections) {
    const { data: createdSection, error: secErr } = await supabase
      .from("survey_sections")
      .insert({
        survey_version_id: targetVersionId,
        title: section.title,
        description: section.description,
        sort_order: section.sort_order,
      })
      .select("id")
      .single();

    if (secErr || !createdSection) {
      return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
    }

    for (const q of section.questions) {
      const { data: createdQuestion, error: qErr } = await supabase
        .from("questions")
        .insert({
          section_id: createdSection.id,
          question_type: q.question_type,
          text: q.text,
          description: q.description,
          is_required: q.is_required,
          is_screening: q.is_screening,
          randomize_options: q.randomize_options,
          config_json: q.config_json,
          sort_order: q.sort_order,
        })
        .select("id")
        .single();

      if (qErr || !createdQuestion) {
        return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
      }

      if (q.options.length > 0) {
        const { error: optErr } = await supabase.from("question_options").insert(
          q.options.map((opt) => ({
            question_id: createdQuestion.id,
            label: opt.label,
            value: opt.value,
            sort_order: opt.sort_order,
          })),
        );
        if (optErr) {
          return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
        }
      }
    }
  }

  return apiSuccess({
    surveyVersionId: targetVersionId,
    versionNumber: targetVersionNumber,
    createdNewVersion: Boolean(!latestVersion || latestVersion.is_locked),
    pricing,
  });
}
