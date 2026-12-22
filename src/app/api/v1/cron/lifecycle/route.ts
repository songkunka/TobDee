import { apiError, apiSuccess } from "@/lib/api/response";
import { runtimePolicy } from "@/lib/env";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { verifyCronSecret } from "@/lib/security/cron";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { DEFAULT_SYSTEM_CONFIGS } from "@/modules/config/pricing";

export async function POST(request: Request) {
  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  let actorId: string | null = null;
  let actorRole: "system" | "admin" = "system";

  const isCronAuthorized = verifyCronSecret(
    request.headers.get("authorization"),
    process.env.CRON_SECRET,
  );

  if (!isCronAuthorized) {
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

    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleRow) {
      return apiError(ERROR_CODES.FORBIDDEN, 403);
    }

    actorId = user.id;
    actorRole = "admin";
  }

  const { data: cfgRow } = await adminClient
    .from("system_configs")
    .select("value_json")
    .eq("key", "quality_review_window_hours")
    .maybeSingle();

  const qualityWindowHours =
    Number(cfgRow?.value_json) || DEFAULT_SYSTEM_CONFIGS.quality_review_window_hours;

  const ledgerMode = runtimePolicy().appEnv === "production" ? "live" : "sandbox";

  const { data: summary, error: rpcError } = await adminClient.rpc(
    "run_marketplace_lifecycle_jobs",
    {
      p_quality_window_hours: qualityWindowHours,
      p_ledger_mode: ledgerMode,
    },
  );

  if (rpcError || !summary || typeof summary !== "object") {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500, {
      reason: "lifecycle_rpc_failed",
    });
  }

  await recordAuditLog({
    actorId,
    actorRole,
    action: "system.lifecycle_jobs_executed",
    entityType: "system",
    entityId: "marketplace_lifecycle",
    after: summary as Record<string, unknown>,
  });

  return apiSuccess(summary);
}
