import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import {
  canTransitionResponseStatus,
  type ResponseStatus,
} from "@/modules/quality/lifecycle";

const appealSchema = z
  .object({
    statement: z.string().trim().min(10).max(2000),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: responseId } = await context.params;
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
  const parsed = appealSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: profile } = await supabase
    .from("respondent_profiles")
    .select("pseudonym_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!profile?.pseudonym_id) {
    return apiError(ERROR_CODES.FORBIDDEN, 403);
  }

  const { data: response } = await adminClient
    .from("survey_responses")
    .select("id, status, appeal_deadline_at")
    .eq("id", responseId)
    .eq("pseudonym_id", profile.pseudonym_id)
    .maybeSingle();

  if (!response) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const check = canTransitionResponseStatus({
    from: response.status as ResponseStatus,
    to: "APPEAL_OPEN",
    actorRole: "respondent",
    appealDeadlineAt: (response.appeal_deadline_at as string | null) ?? null,
  });

  if (!check.allowed) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, { reason: check.reason });
  }

  const { data: appeal, error } = await adminClient
    .from("appeals")
    .insert({
      response_id: responseId,
      respondent_pseudonym_id: profile.pseudonym_id,
      statement: parsed.data.statement,
      status: "OPEN",
    })
    .select("id, status, created_at")
    .single();

  if (error || !appeal) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  await adminClient
    .from("survey_responses")
    .update({ status: "APPEAL_OPEN", updated_at: new Date().toISOString() })
    .eq("id", responseId);

  await recordAuditLog({
    actorId: user.id,
    actorRole: "respondent",
    action: "response.appeal_opened",
    entityType: "survey_responses",
    entityId: responseId,
    after: { appealId: appeal.id },
  });

  return apiSuccess({ appeal, status: "APPEAL_OPEN" }, 201);
}
