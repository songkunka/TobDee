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

  const { data: projects, error } = await adminClient
    .from("research_projects")
    .select(
      "id, title, description, category, published_at, surveys(id, survey_versions(id, version_number, estimated_minutes, reward_satang_snapshot, currency, status))",
    )
    .eq("status", "PUBLISHED")
    .order("published_at", { ascending: false });

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess(
    { surveys: projects ?? [] },
    200,
    { isMock: true, mode: "sandbox" },
  );
}
