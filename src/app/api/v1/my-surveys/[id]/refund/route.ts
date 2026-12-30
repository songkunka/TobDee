import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { buildScopedIdempotencyKey } from "@/lib/security/hardening";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import {
  evaluateProjectRefundEligibility,
  IN_FLIGHT_RESPONSE_STATUSES,
  isMissingRelationError,
  normalizeRefundRequestRow,
  OPEN_REFUND_REQUEST_STATUSES,
  projectRefundRequestCreateSchema,
  type ProjectRefundRequestItem,
} from "@/modules/payment/refunds";

const uuidSchema = z.string().uuid();

const REFUND_SELECT_COLUMNS =
  "id, project_id, requester_user_id, amount_satang, status, reason, destination_note, transfer_ref, rejection_reason, decided_by, decided_at, ledger_tx_id, created_at, updated_at";

async function loadProjectRefundState(
  adminClient: SupabaseClient,
  projectId: string,
): Promise<{
  availableSatang: number;
  reservedSatang: number;
  inFlightResponseCount: number;
  openRefundCount: number;
  requests: ProjectRefundRequestItem[];
  migrationPending: boolean;
}> {
  const [walletRes, surveysRes, refundsRes] = await Promise.all([
    adminClient
      .from("project_wallets")
      .select("available_satang, reserved_satang")
      .eq("project_id", projectId)
      .maybeSingle(),
    adminClient.from("surveys").select("id").eq("project_id", projectId),
    adminClient
      .from("project_refund_requests")
      .select(REFUND_SELECT_COLUMNS)
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const availableSatang = Number(walletRes.data?.available_satang ?? 0);
  const reservedSatang = Number(walletRes.data?.reserved_satang ?? 0);

  const surveyIds = (surveysRes.data ?? [])
    .map((s) => (typeof s.id === "string" ? s.id : null))
    .filter((id): id is string => Boolean(id));

  let inFlightResponseCount = 0;
  if (surveyIds.length > 0) {
    const { count } = await adminClient
      .from("survey_responses")
      .select("id", { count: "exact", head: true })
      .in("survey_id", surveyIds)
      .in("status", [...IN_FLIGHT_RESPONSE_STATUSES]);
    inFlightResponseCount = typeof count === "number" ? count : 0;
  }

  if (refundsRes.error) {
    if (isMissingRelationError(refundsRes.error)) {
      return {
        availableSatang,
        reservedSatang,
        inFlightResponseCount,
        openRefundCount: 0,
        requests: [],
        migrationPending: true,
      };
    }
    throw new Error(`refund_requests_query_failed:${refundsRes.error.message}`);
  }

  const requests = (refundsRes.data ?? []).map((row) =>
    normalizeRefundRequestRow(row as Record<string, unknown>),
  );
  const openSet = new Set<string>(OPEN_REFUND_REQUEST_STATUSES);
  const openRefundCount = requests.filter((r) => openSet.has(r.status)).length;

  return {
    availableSatang,
    reservedSatang,
    inFlightResponseCount,
    openRefundCount,
    requests,
    migrationPending: false,
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await context.params;
  if (!uuidSchema.safeParse(projectId).success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "invalid_project_id",
    });
  }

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

  const { data: project } = await supabase
    .from("research_projects")
    .select("id")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  try {
    const state = await loadProjectRefundState(adminClient, projectId);
    const eligibility = evaluateProjectRefundEligibility({
      availableSatang: state.availableSatang,
      reservedSatang: state.reservedSatang,
      inFlightResponseCount: state.inFlightResponseCount,
      openRefundCount: state.openRefundCount,
    });

    return apiSuccess({
      projectId,
      availableSatang: state.availableSatang,
      reservedSatang: state.reservedSatang,
      inFlightResponseCount: state.inFlightResponseCount,
      eligibility,
      requests: state.requests,
      ...(state.migrationPending ? { migrationPending: true } : {}),
    });
  } catch {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await context.params;
  if (!uuidSchema.safeParse(projectId).success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "invalid_project_id",
    });
  }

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

  const idempotencyKey = buildScopedIdempotencyKey(
    projectId,
    request.headers.get("Idempotency-Key"),
  );
  if (!idempotencyKey) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "idempotency_key_header_required",
    });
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

  const body: unknown = await request.json().catch(() => null);
  const parsed = projectRefundRequestCreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  let state;
  try {
    state = await loadProjectRefundState(adminClient, projectId);
  } catch {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  if (state.migrationPending) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503, {
      reason: "refund_table_migration_pending",
    });
  }

  // Idempotent replay check before eligibility enforcement.
  const { data: existingByKey } = await adminClient
    .from("project_refund_requests")
    .select(REFUND_SELECT_COLUMNS)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();

  if (existingByKey) {
    if (Number(existingByKey.amount_satang) !== parsed.data.amount_satang) {
      return apiError(ERROR_CODES.FORBIDDEN, 409, {
        reason: "idempotency_payload_mismatch",
      });
    }
    return apiSuccess(
      {
        request: normalizeRefundRequestRow(
          existingByKey as Record<string, unknown>,
        ),
        replayed: true,
      },
      200,
    );
  }

  const eligibility = evaluateProjectRefundEligibility({
    availableSatang: state.availableSatang,
    reservedSatang: state.reservedSatang,
    inFlightResponseCount: state.inFlightResponseCount,
    openRefundCount: state.openRefundCount,
    requestedAmountSatang: parsed.data.amount_satang,
  });

  if (!eligibility.eligible) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 422, {
      reason: eligibility.blockingReasons[0] ?? "refund_not_eligible",
      blockingReasons: eligibility.blockingReasons,
      maxRefundableSatang: eligibility.maxRefundableSatang,
    });
  }

  const { data: inserted, error: insertError } = await adminClient
    .from("project_refund_requests")
    .insert({
      project_id: projectId,
      requester_user_id: user.id,
      amount_satang: parsed.data.amount_satang,
      status: "REQUESTED",
      reason: parsed.data.reason,
      destination_note: parsed.data.destination_note ?? null,
      idempotency_key: idempotencyKey,
    })
    .select(REFUND_SELECT_COLUMNS)
    .single();

  if (insertError?.code === "23505") {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "active_refund_request_in_progress",
    });
  }
  if (insertError || !inserted) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const normalized = normalizeRefundRequestRow(
    inserted as Record<string, unknown>,
  );

  await recordAuditLog({
    actorId: user.id,
    actorRole: "user",
    action: "project_refund.requested",
    entityType: "project_refund_requests",
    entityId: normalized.id,
    after: {
      projectId,
      amountSatang: normalized.amountSatang,
      status: normalized.status,
    },
  });

  return apiSuccess(
    {
      request: normalized,
    },
    201,
  );
}
