import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { runtimePolicy } from "@/lib/env";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import {
  buildReserveReleaseEntries,
  postLedgerTransaction,
} from "@/modules/ledger/service";
import {
  canTransitionProjectStatus,
  type ProjectStatus,
} from "@/modules/projects/lifecycle";

const projectStatusActionSchema = z
  .object({
    action: z.enum(["pause", "resume", "close"]),
    reason: z.string().trim().max(300).optional(),
  })
  .strict();

const IN_FLIGHT_RESPONSE_STATUSES = [
  "STARTED",
  "SUBMITTED",
  "PENDING_REVIEW",
  "UNDER_REVIEW",
  "REJECTED_APPEALABLE",
  "APPEAL_OPEN",
] as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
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
  const parsed = projectStatusActionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  // Ownership check via authenticated RLS client.
  const { data: project } = await supabase
    .from("research_projects")
    .select("id, owner_id, status, requires_ethics_approval")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const targetStatus: ProjectStatus =
    parsed.data.action === "pause"
      ? "PAUSED"
      : parsed.data.action === "resume"
        ? "PUBLISHED"
        : "CLOSED";

  const check = canTransitionProjectStatus({
    from: project.status as ProjectStatus,
    to: targetStatus,
    actorRole: "user",
    requireAdminReviewAllProjects: true,
    requiresEthicsApproval: Boolean(project.requires_ethics_approval),
  });

  if (!check.allowed) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: check.reason,
      currentStatus: project.status,
      requestedStatus: targetStatus,
    });
  }

  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status: targetStatus,
    updated_at: nowIso,
  };
  if (targetStatus === "CLOSED") {
    patch.closed_at = nowIso;
  }

  // Atomic optimistic CAS guard prevents concurrent state races.
  const { data: updated, error: updateErr } = await adminClient
    .from("research_projects")
    .update(patch)
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .eq("status", project.status)
    .select("id, status, closed_at")
    .maybeSingle();

  if (updateErr) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }
  if (!updated) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "concurrent_status_change",
    });
  }

  // On permanent CLOSE, safely release ONLY unused reserved funds above in-flight responses.
  let releasedSatang = 0;
  if (targetStatus === "CLOSED") {
    try {
      await adminClient.rpc("release_expired_quota_reservations");
    } catch {
      // Non-blocking best-effort cleanup before calculating releasable balance.
    }

    const [{ data: wallet }, { data: survey }] = await Promise.all([
      adminClient
        .from("project_wallets")
        .select("reserved_satang")
        .eq("project_id", projectId)
        .maybeSingle(),
      adminClient
        .from("surveys")
        .select("id")
        .eq("project_id", projectId)
        .maybeSingle(),
    ]);

    const reservedSatang = Number(wallet?.reserved_satang ?? 0);
    if (reservedSatang > 0 && survey) {
      const { data: inFlightRows } = await adminClient
        .from("survey_responses")
        .select("id, survey_versions(total_cost_per_response_satang)")
        .eq("survey_id", survey.id)
        .in("status", [...IN_FLIGHT_RESPONSE_STATUSES]);

      const requiredForInFlight = (inFlightRows ?? []).reduce((sum, row) => {
        const ver = Array.isArray(row.survey_versions)
          ? row.survey_versions[0]
          : row.survey_versions;
        return sum + Number(ver?.total_cost_per_response_satang ?? 0);
      }, 0);

      const releasable = Math.max(0, reservedSatang - requiredForInFlight);
      if (releasable > 0) {
        const ledgerMode: "sandbox" | "live" =
          runtimePolicy().appEnv === "production" ? "live" : "sandbox";
        await postLedgerTransaction(adminClient, {
          idempotencyKey: `close-release:${projectId}`,
          txType: "RESERVE_RELEASED",
          referenceType: "research_projects",
          referenceId: projectId,
          mode: ledgerMode,
          createdBy: user.id,
          metadata: {
            reason: parsed.data.reason ?? "project_closed_unused_reserve",
          },
          entries: buildReserveReleaseEntries(projectId, releasable),
        });
        releasedSatang = releasable;
      }
    }
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole: "user",
    action: "project.status_changed",
    entityType: "research_projects",
    entityId: projectId,
    before: { status: project.status },
    after: {
      status: targetStatus,
      action: parsed.data.action,
      releasedSatang,
    },
  });

  return apiSuccess({
    projectId,
    status: String(updated.status),
    closedAt: updated.closed_at ? String(updated.closed_at) : null,
    releasedSatang,
  });
}
