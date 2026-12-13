import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { createSupabaseServerClient } from "@/lib/supabase/v1";

export async function GET(
  _request: Request,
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

  const { data: project } = await supabase
    .from("research_projects")
    .select("id")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: wallet } = await supabase
    .from("project_wallets")
    .select("available_satang, reserved_satang, currency, updated_at")
    .eq("project_id", projectId)
    .maybeSingle();

  return apiSuccess(
    {
      projectId,
      currency: "THB",
      availableSatang: Number(wallet?.available_satang ?? 0),
      reservedSatang: Number(wallet?.reserved_satang ?? 0),
      updatedAt: wallet?.updated_at ?? null,
    },
    200,
    { isMock: true, mode: "sandbox" },
  );
}
