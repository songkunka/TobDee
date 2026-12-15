import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";

export async function GET() {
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

  const { data: profile } = await supabase
    .from("respondent_profiles")
    .select("pseudonym_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!profile?.pseudonym_id) {
    return apiSuccess({ history: [] });
  }

  const { data: responses, error } = await adminClient
    .from("survey_responses")
    .select(
      "id, survey_id, status, started_at, submitted_at, rejected_notified_at, appeal_deadline_at, reward_satang_snapshot, surveys(id, research_projects(id, title, category)), quality_flags(reason_code, note, created_at), appeals(id, status, statement, created_at)",
    )
    .eq("pseudonym_id", profile.pseudonym_id)
    .order("started_at", { ascending: false })
    .limit(100);

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess({ history: responses ?? [] });
}
