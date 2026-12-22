import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { adminErasureExecuteSchema } from "@/modules/admin/schemas";
import { recordAuditLog } from "@/modules/audit/service";
import { evaluatePreErasureGate } from "@/modules/privacy/erasure";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: requestId } = await context.params;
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

  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .maybeSingle();

  if (!roleRow) {
    return apiError(ERROR_CODES.FORBIDDEN, 403);
  }

  const body: unknown = await request.json().catch(() => ({}));
  const parsed = adminErasureExecuteSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: erasureReq } = await adminClient
    .from("erasure_requests")
    .select("id, user_id, status, blocking_reasons")
    .eq("id", requestId)
    .maybeSingle();

  if (!erasureReq) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  if (erasureReq.user_id === user.id) {
    return apiError(ERROR_CODES.FORBIDDEN, 403, {
      reason: "cannot_erase_own_admin_account",
    });
  }

  if (
    !["REQUESTED", "PENDING_OBLIGATIONS", "IN_PROGRESS"].includes(
      String(erasureReq.status),
    )
  ) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "erasure_already_processed",
      status: erasureReq.status,
    });
  }

  // Re-evaluate live Pre-Erasure Gate right before destructive execution.
  const targetUserId = String(erasureReq.user_id);
  const { data: profile } = await adminClient
    .from("respondent_profiles")
    .select("pseudonym_id")
    .eq("user_id", targetUserId)
    .maybeSingle();

  let pendingReviewResponses = 0;
  let underReviewResponses = 0;
  let openAppeals = 0;

  if (profile?.pseudonym_id) {
    const [{ count: pendingCount }, { count: underCount }, { count: appealCount }] =
      await Promise.all([
        adminClient
          .from("survey_responses")
          .select("id", { count: "exact", head: true })
          .eq("pseudonym_id", profile.pseudonym_id)
          .in("status", ["SUBMITTED", "PENDING_REVIEW", "REJECTED_APPEALABLE"]),
        adminClient
          .from("survey_responses")
          .select("id", { count: "exact", head: true })
          .eq("pseudonym_id", profile.pseudonym_id)
          .in("status", ["UNDER_REVIEW", "APPEAL_OPEN"]),
        adminClient
          .from("appeals")
          .select("id", { count: "exact", head: true })
          .eq("respondent_pseudonym_id", profile.pseudonym_id)
          .eq("status", "OPEN"),
      ]);
    pendingReviewResponses = pendingCount ?? 0;
    underReviewResponses = underCount ?? 0;
    openAppeals = appealCount ?? 0;
  }

  const { count: wdCount } = await adminClient
    .from("withdrawal_requests")
    .select("id", { count: "exact", head: true })
    .eq("user_id", targetUserId)
    .in("status", ["REQUESTED", "RISK_CHECK", "PROCESSING"]);

  const gate = evaluatePreErasureGate({
    pendingReviewResponses,
    underReviewResponses,
    openAppeals,
    activeWithdrawals: wdCount ?? 0,
  });

  if (!gate.canEraseImmediately) {
    await adminClient
      .from("erasure_requests")
      .update({
        status: "PENDING_OBLIGATIONS",
        blocking_reasons: gate.blockingReasons,
        updated_at: new Date().toISOString(),
      })
      .eq("id", requestId);

    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "erasure_blocked_by_obligations",
      blockingReasons: gate.blockingReasons,
    });
  }

  // Atomic CAS claim before executing the 3-tier erasure RPC.
  const { data: claimed, error: claimErr } = await adminClient
    .from("erasure_requests")
    .update({
      status: "IN_PROGRESS",
      blocking_reasons: [],
      handled_by: user.id,
      updated_at: new Date().toISOString(),
    })
    .eq("id", requestId)
    .in("status", ["REQUESTED", "PENDING_OBLIGATIONS"])
    .select("id")
    .maybeSingle();

  if (claimErr) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }
  if (!claimed) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "concurrent_status_change",
    });
  }

  const { error: rpcError } = await adminClient.rpc("execute_pdpa_erasure", {
    p_user_id: targetUserId,
    p_request_id: requestId,
    p_admin_id: user.id,
    p_ledger_retention_years: 7,
  });

  if (rpcError) {
    await adminClient
      .from("erasure_requests")
      .update({
        status: "REQUESTED",
        updated_at: new Date().toISOString(),
      })
      .eq("id", requestId)
      .eq("status", "IN_PROGRESS");
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500, {
      reason: "erasure_rpc_failed",
    });
  }

  // Best-effort cleanup of Supabase Auth metadata and private avatar files.
  try {
    await adminClient.auth.admin.updateUserById(targetUserId, {
      app_metadata: {},
      user_metadata: {},
    });
  } catch {
    // Non-blocking: core DB 3-tier erasure already committed atomically.
  }

  try {
    const { data: avatarFiles } = await adminClient.storage
      .from("avatars")
      .list(targetUserId);
    if (avatarFiles && avatarFiles.length > 0) {
      await adminClient.storage
        .from("avatars")
        .remove(avatarFiles.map((f) => `${targetUserId}/${f.name}`));
    }
  } catch {
    // Non-blocking if bucket has no files for user.
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole: "admin",
    action: "admin.pdpa_erasure_executed",
    entityType: "erasure_requests",
    entityId: requestId,
    before: { status: erasureReq.status },
    after: {
      status: "PARTIALLY_RETAINED_LEGAL",
      targetUserId,
      confirmNote: parsed.data.confirm_note ?? null,
    },
  });

  return apiSuccess({
    requestId,
    status: "PARTIALLY_RETAINED_LEGAL",
  });
}
