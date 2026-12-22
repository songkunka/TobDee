import { runtimePolicy } from '@/lib/env';
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { evaluatePreErasureGate } from "@/modules/privacy/erasure";
import { erasureRequestCreateSchema } from "@/modules/profiles/schemas";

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

  const { data, error } = await supabase
    .from("erasure_requests")
    .select(
      "id, status, blocking_reasons, identity_erased_at, responses_anonymized_at, ledger_retention_basis, ledger_retention_until, created_at, updated_at",
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess({ requests: data ?? [] });
}

export async function POST(request: Request) {
  if (!runtimePolicy().accountWrites) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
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
  const parsed = erasureRequestCreateSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  // Prevent duplicate open erasure requests for the same user.
  const { data: existingOpen } = await adminClient
    .from("erasure_requests")
    .select("id, status, blocking_reasons, created_at")
    .eq("user_id", user.id)
    .in("status", ["REQUESTED", "PENDING_OBLIGATIONS", "IN_PROGRESS"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingOpen) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "erasure_request_already_open",
      existingRequestId: existingOpen.id,
      status: existingOpen.status,
    });
  }

  // Evaluate Pre-Erasure Gate for unsettled obligations before proceeding.
  const { data: profile } = await supabase
    .from("respondent_profiles")
    .select("pseudonym_id")
    .eq("user_id", user.id)
    .maybeSingle();

  let pendingReviewResponses = 0;
  let underReviewResponses = 0;
  let openAppeals = 0;

  if (profile?.pseudonym_id) {
    // Include SUBMITTED and REJECTED_APPEALABLE alongside PENDING_REVIEW so unsettled obligations cannot bypass the gate.
    const { count: pendingCount } = await adminClient
      .from("survey_responses")
      .select("id", { count: "exact", head: true })
      .eq("pseudonym_id", profile.pseudonym_id)
      .in("status", ["SUBMITTED", "PENDING_REVIEW", "REJECTED_APPEALABLE"]);
    pendingReviewResponses = pendingCount ?? 0;

    const { count: underCount } = await adminClient
      .from("survey_responses")
      .select("id", { count: "exact", head: true })
      .eq("pseudonym_id", profile.pseudonym_id)
      .in("status", ["UNDER_REVIEW", "APPEAL_OPEN"]);
    underReviewResponses = underCount ?? 0;

    const { count: appealCount } = await adminClient
      .from("appeals")
      .select("id", { count: "exact", head: true })
      .eq("respondent_pseudonym_id", profile.pseudonym_id)
      .eq("status", "OPEN");
    openAppeals = appealCount ?? 0;
  }

  const { count: wdCount } = await adminClient
    .from("withdrawal_requests")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .in("status", ["REQUESTED", "RISK_CHECK", "PROCESSING"]);

  const gate = evaluatePreErasureGate({
    pendingReviewResponses,
    underReviewResponses,
    openAppeals,
    activeWithdrawals: wdCount ?? 0,
  });

  const { data: created, error } = await adminClient
    .from("erasure_requests")
    .insert({
      user_id: user.id,
      status: gate.initialStatus,
      blocking_reasons: gate.blockingReasons,
      notes: parsed.data.notes ?? null,
    })
    .select("id, status, blocking_reasons, created_at")
    .single();

  if (error || !created) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole: "user",
    action: "erasure_request.create",
    entityType: "erasure_requests",
    entityId: created.id,
    after: {
      status: created.status,
      blockingReasons: created.blocking_reasons,
    },
  });

  return apiSuccess({ request: created, gate }, 201);
}
