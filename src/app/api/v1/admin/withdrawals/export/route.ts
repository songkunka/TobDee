import { apiError } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { neutralizeSpreadsheetCell } from "@/lib/security/hardening";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";

function csvCell(value: unknown): string {
  const safe = neutralizeSpreadsheetCell(value);
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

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

  const { data: roleRows } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .in("role", ["admin", "finance_operator"]);

  if (!roleRows || roleRows.length === 0) {
    return apiError(ERROR_CODES.FORBIDDEN, 403);
  }
  const actorRole = roleRows.some((r) => r.role === "admin")
    ? "admin"
    : "finance_operator";

  const { data: withdrawals, error } = await adminClient
    .from("withdrawal_requests")
    .select(
      "id, user_id, amount_satang, fee_satang, status, idempotency_key, created_at",
    )
    .in("status", ["REQUESTED", "RISK_CHECK", "PROCESSING"])
    .order("created_at", { ascending: true })
    .limit(500);

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const rows = withdrawals ?? [];
  const userIds = Array.from(new Set(rows.map((r) => String(r.user_id))));
  const nameMap = new Map<string, string>();
  if (userIds.length > 0) {
    const { data: users } = await adminClient
      .from("users")
      .select("id, display_name")
      .in("id", userIds);
    for (const u of users ?? []) {
      nameMap.set(String(u.id), String(u.display_name ?? "ผู้ใช้งาน"));
    }
  }

  const headers = [
    "withdrawal_id",
    "user_id",
    "display_name",
    "payout_amount_thb",
    "fee_thb",
    "total_debit_thb",
    "status",
    "created_at",
    "idempotency_key",
  ];

  const dataLines = rows.map((w) => {
    const amount = Number(w.amount_satang ?? 0);
    const fee = Number(w.fee_satang ?? 0);
    return [
      w.id,
      w.user_id,
      nameMap.get(String(w.user_id)) ?? "ผู้ใช้งาน",
      (amount / 100).toFixed(2),
      (fee / 100).toFixed(2),
      ((amount + fee) / 100).toFixed(2),
      w.status,
      w.created_at,
      w.idempotency_key,
    ]
      .map(csvCell)
      .join(",");
  });

  await recordAuditLog({
    actorId: user.id,
    actorRole,
    action: "admin.withdrawals_batch_exported",
    entityType: "withdrawal_requests",
    entityId: "batch",
    after: { rowCount: rows.length },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  const csvContent = `\uFEFF${[headers.map(csvCell).join(","), ...dataLines].join("\r\n")}`;

  return new Response(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tobdee-withdrawals-${stamp}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
