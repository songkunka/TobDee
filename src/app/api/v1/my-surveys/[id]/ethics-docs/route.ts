import { publicationSandbox } from '@/modules/surveys/sandbox';
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  isMatchingEthicsExtension,
  isStrictEthicsDocPath,
  matchesDocumentMagicBytes,
} from "@/lib/security/hardening";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/v1";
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

  const { data: owner } = await supabase.from('research_projects').select('owner_id')
    .eq('id', projectId).eq('owner_id', user.id).maybeSingle();
  if (owner?.owner_id !== user.id) return apiError(ERROR_CODES.NOT_FOUND, 404);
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
  if (!publicationSandbox()) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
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

  const admin = createSupabaseAdminClient();
  if (!admin || (await admin.storage.getBucket('ethics-docs')).data?.public !== false)
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  const body: unknown = await request.json().catch(() => null);
  const parsed = createDocMetadataSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const {data: survey} = await supabase.from('surveys').select('id').eq('project_id', projectId).maybeSingle();
  const {data: version} = survey ? await supabase.from('survey_versions').select('id,is_locked,status')
    .eq('survey_id', survey.id).order('version_number',{ascending:false}).limit(1).maybeSingle() : {data:null};
  if (!version || version.is_locked || version.status !== 'DRAFT' || version.id !== parsed.data.approved_version_id)
    return apiError(ERROR_CODES.FORBIDDEN, 409);

  // Ensure path stays scoped inside this project's private prefix and matches MIME extension.
  if (!isStrictEthicsDocPath(parsed.data.storage_path, projectId)) {
    return apiError(ERROR_CODES.FORBIDDEN, 403, {
      reason: "invalid_storage_path_prefix",
    });
  }

  const ext = parsed.data.storage_path.split(".").pop() ?? "";
  if (!isMatchingEthicsExtension(parsed.data.mime_type, ext)) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "mime_extension_mismatch",
    });
  }

  const { data: file, error: missing } = await admin.storage.from('ethics-docs').info(parsed.data.storage_path);
  if (missing || !file || file.metadata?.mimetype !== parsed.data.mime_type || file.metadata?.size !== parsed.data.size_bytes)
    return apiError(ERROR_CODES.VALIDATION_FAILED, 422);

  // Verify actual magic bytes of uploaded object; delete spoofed/oversized objects immediately.
  const { data: blob, error: dlErr } = await admin.storage
    .from("ethics-docs")
    .download(parsed.data.storage_path);
  if (dlErr || !blob) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 422, {
      reason: "uploaded_object_unreadable",
    });
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (
    bytes.byteLength <= 0 ||
    bytes.byteLength > 10 * 1024 * 1024 ||
    !matchesDocumentMagicBytes(bytes, parsed.data.mime_type)
  ) {
    await admin.storage
      .from("ethics-docs")
      .remove([parsed.data.storage_path])
      .catch(() => null);
    return apiError(ERROR_CODES.VALIDATION_FAILED, 422, {
      reason: "invalid_document_signature",
    });
  }

  const { data: doc, error } = await admin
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
    actorRole: "user",
    action: "ethics_document.upload",
    entityType: "ethics_document",
    entityId: doc.id,
    after: { doc_type: doc.doc_type, status: doc.status },
  });

  return apiSuccess({ document: doc }, 201);
}
