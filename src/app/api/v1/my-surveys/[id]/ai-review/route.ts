import { publicationSandbox } from '@/modules/surveys/sandbox';
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { DEFAULT_SYSTEM_CONFIGS } from "@/modules/config/pricing";
import { createProviders } from "@/providers";
import { sanitizeSurveyForAI } from "@/providers/ai/interface";

const aiReviewRequestSchema = z
  .object({
    versionId: z.string().uuid().optional(),
    reviewType: z.enum(["questionnaire", "ethics"]),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!publicationSandbox()) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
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

  const body: unknown = await request.json().catch(() => null);
  const parsed = aiReviewRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: project } = await supabase
    .from("research_projects")
    .select("id, owner_id, objective, category")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  // Enforce per-project AI review cap from system_configs.
  const { data: capConfig } = await supabase
    .from("system_configs")
    .select("value_json")
    .eq("key", "ai_max_reviews_per_project")
    .maybeSingle();

  const maxReviews =
    Number(capConfig?.value_json) ||
    DEFAULT_SYSTEM_CONFIGS.ai_max_reviews_per_project;

  const { count: existingReviews } = await supabase
    .from("ai_reviews")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId);

  if ((existingReviews ?? 0) >= maxReviews) {
    return apiError(ERROR_CODES.FORBIDDEN, 429, {
      reason: "ai_review_limit_reached",
      maxReviews,
    });
  }

  const { data: survey } = await supabase
    .from("surveys")
    .select("id")
    .eq("project_id", projectId)
    .maybeSingle();

  if (!survey) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: version } = await supabase
    .from("survey_versions")
    .select("id,status,is_locked,updated_at")
    .eq("survey_id", survey.id)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!version || version.status!=="DRAFT" || version.is_locked) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  if (parsed.data.versionId && parsed.data.versionId !== version.id) return apiError(ERROR_CODES.FORBIDDEN, 409);
  const { data: sections } = await supabase
    .from("survey_sections")
    .select("id")
    .eq("survey_version_id", version.id);

  const sectionIds = (sections ?? []).map((s) => s.id as string);
  const { data: questions } =
    sectionIds.length > 0
      ? await supabase
          .from("questions")
          .select("id, question_type, text")
          .in("section_id", sectionIds)
      : { data: [] };

  if (!questions || questions.length === 0) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 422, {
      reason: "survey_has_no_questions",
    });
  }

  const sanitizedInput = sanitizeSurveyForAI({
    surveyVersionId: version.id,
    objective: project.objective,
    category: project.category,
    questions: questions.map((q) => ({
      id: q.id,
      type: q.question_type,
      text: q.text,
    })),
  });

  const { ai } = createProviders();
  const output =
    parsed.data.reviewType === "questionnaire"
      ? await ai.reviewQuestionnaire(sanitizedInput)
      : await ai.screenEthicsRisk(sanitizedInput);

  const { data: saved, error: insertError } = await adminClient
    .from("ai_reviews")
    .insert({
      project_id: projectId,
      survey_version_id: version.id,
      review_type: parsed.data.reviewType,
      provider: output.provider,
      model: output.model,
      prompt_version: output.promptVersion,
      output_json: output,
      status: "COMPLETED",
      is_ethics_approval: false,
      can_decide_ethics: false,
      is_mock: output.isMock,
      created_by: user.id,
    })
    .select("id, review_type, provider, model, is_ethics_approval, can_decide_ethics, is_mock, created_at")
    .single();

  if (insertError || !saved) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess(
    {
      review: saved,
      output,
    },
    201,
    { isMock: output.isMock },
  );
}
