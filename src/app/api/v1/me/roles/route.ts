import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { ACTIVE_ROLE_COOKIE } from "@/lib/routing";
import {
  assertSelfAssignableRoles,
  selfAssignRolesSchema,
} from "@/lib/security/rbac";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";

export async function POST(request: Request) {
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
  const parsed = selfAssignRolesSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const check = assertSelfAssignableRoles(parsed.data.roles);
  if (!check.allowed) {
    return apiError(ERROR_CODES.ROLE_NOT_SELF_ASSIGNABLE, 403, {
      disallowed: check.disallowed,
    });
  }

  const rows = parsed.data.roles.map((role) => ({
    user_id: user.id,
    role,
    granted_by: user.id,
  }));

  const { error: upsertError } = await adminClient
    .from("user_roles")
    .upsert(rows, { onConflict: "user_id,role", ignoreDuplicates: true });

  if (upsertError) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole: parsed.data.roles[0] ?? "respondent",
    action: "user_roles.self_assign",
    entityType: "user_roles",
    entityId: user.id,
    after: { roles: parsed.data.roles },
  });

  const primaryRole = parsed.data.roles[0] ?? "respondent";
  const response = NextResponse.json(
    { ok: true, data: { roles: parsed.data.roles } },
    { status: 200 },
  );
  response.cookies.set(ACTIVE_ROLE_COOKIE, primaryRole, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
  });
  return response;
}
