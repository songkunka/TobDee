import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { createSupabaseServerClient } from "@/lib/supabase/v1";
import { recordAuditLog } from "@/modules/audit/service";
import { ALLOWED_ETHICS_MIME_TYPES } from "@/providers/storage/interface";

const createDocMetadataSchema = z
  .object({
    doc_type: z.string().trim().min(1).max(80),
    storage_path: z.string().trim().min(3).max(300),
    institution: z.string().trim().max(150).nullable().optional(),
    reference_number: z.string().trim().max(100).nullable().optional(),
    approval_date: z.string().date().nullable().optional(),
    expiry_date: z.string().date().nullable().optional(),
    approved_version_id: z.string().uuid().nullable().optional(),
    mime_type: z.enum(ALLOWED_ETHICS_MIME_TYPES),
    size_bytes: z.number().int().positive().max(10 * 1024 * 1024),
  })
  .strict();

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

  const { data: docs, error } = await supabase
    .from("ethics_documents")
    .select(
      "id, doc_type, institution, reference_number, approval_date, expiry_date, approved_version_id, mime_type, size_bytes, status, created_at",
    )
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess({ documents: docs ?? [] });
}

export async function POST(
  request: Request,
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

  const body: unknown = await request.json().catch(() => null);
  const parsed = createDocMetadataSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  // Ensure path stays scoped inside this project's private prefix.
  if (!parsed.data.storage_path.startsWith(`${projectId}/`)) {
    return apiError(ERROR_CODES.FORBIDDEN, 403, {
      reason: "invalid_storage_path_prefix",
    });
  }

  const { data: doc, error } = await supabase
    .from("ethics_documents")
    .insert({
      project_id: projectId,
      ...parsed.data,
      uploaded_by: user.id,
      status: "UPLOADED",
    })
    .select(
      "id, doc_type, institution, reference_number, approval_date, expiry_date, status, created_at",
    )
    .single();

  if (error || !doc) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole: "researcher",
    action: "ethics_document.upload",
    entityType: "ethics_document",
    entityId: doc.id,
    after: { doc_type: doc.doc_type, status: doc.status },
  });

  return apiSuccess({ document: doc }, 201);
}
