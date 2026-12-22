import { runtimePolicy } from '@/lib/env';
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { isStrictEthicsDocPath } from "@/lib/security/hardening";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { createProviders } from "@/providers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ docId: string }> },
) {
  if (!runtimePolicy().sandboxWrites) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  const { docId } = await context.params;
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

  const { data: roles } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .in("role", ["admin", "ethics_reviewer"]);

  if (!roles || roles.length === 0) {
    return apiError(ERROR_CODES.FORBIDDEN, 403);
  }

  const { data: doc } = await adminClient
    .from("ethics_documents")
    .select("id, project_id, storage_path")
    .eq("id", docId)
    .maybeSingle();

  if (!doc) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  if (!isStrictEthicsDocPath(doc.storage_path, String(doc.project_id ?? ""))) {
    return apiError(ERROR_CODES.FORBIDDEN, 403, {
      reason: "invalid_storage_path_prefix",
    });
  }

  const { storage } = createProviders();
  const signed = await storage.createSignedDownloadUrl({
    bucket: "ethics-docs",
    path: doc.storage_path,
    expiresInSeconds: 300,
  });

  await recordAuditLog({
    actorId: user.id,
    actorRole: (roles[0]?.role as "admin" | "ethics_reviewer") ?? "admin",
    action: "ethics_document.view_url_issued",
    entityType: "ethics_document",
    entityId: docId,
    after: { expiresAt: signed.expiresAt },
  });

  return apiSuccess(signed, 200, { isMock: signed.isMock });
}
