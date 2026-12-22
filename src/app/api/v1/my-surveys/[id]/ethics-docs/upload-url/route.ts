import { publicationSandbox } from '@/modules/surveys/sandbox';
import crypto from "node:crypto";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { isMatchingEthicsExtension } from "@/lib/security/hardening";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/v1";
import { createProviders } from "@/providers";
import {
  ALLOWED_ETHICS_MIME_TYPES,
  validatePrivateFileUpload,
} from "@/providers/storage/interface";

const MAX_ETHICS_DOCS_PER_PROJECT = 10;
const UPLOADABLE_PROJECT_STATUSES = new Set([
  "DRAFT",
  "NEEDS_REVISION",
  "WAITING_FOR_DOCUMENTS",
  "NEEDS_ETHICS_REVIEW",
]);

const uploadUrlSchema = z
  .object({
    mimeType: z.enum(ALLOWED_ETHICS_MIME_TYPES),
    sizeBytes: z.number().int().positive(),
    extension: z.enum(["pdf", "png", "jpg", "jpeg"]),
  })
  .strict();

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
    .select("id, status")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  if (!UPLOADABLE_PROJECT_STATUSES.has(String(project.status))) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "project_not_accepting_ethics_uploads",
      status: project.status,
    });
  }

  const admin = createSupabaseAdminClient();
  if (!admin || (await admin.storage.getBucket('ethics-docs')).data?.public !== false)
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);

  const { count: existingDocsCount } = await admin
    .from("ethics_documents")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId);

  if ((existingDocsCount ?? 0) >= MAX_ETHICS_DOCS_PER_PROJECT) {
    return apiError(ERROR_CODES.FORBIDDEN, 429, {
      reason: "ethics_doc_limit_reached",
      maxDocs: MAX_ETHICS_DOCS_PER_PROJECT,
    });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = uploadUrlSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  if (!isMatchingEthicsExtension(parsed.data.mimeType, parsed.data.extension)) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "mime_extension_mismatch",
    });
  }

  const check = validatePrivateFileUpload({
    mimeType: parsed.data.mimeType,
    sizeBytes: parsed.data.sizeBytes,
  });
  if (!check.valid) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: check.reason,
    });
  }

  const objectPath = `${projectId}/${crypto.randomUUID()}.${parsed.data.extension}`;
  const { storage } = createProviders();

  const signed = await storage.createSignedUploadUrl({
    bucket: "ethics-docs",
    path: objectPath,
    mimeType: parsed.data.mimeType,
    sizeBytes: parsed.data.sizeBytes,
    expiresInSeconds: 300,
  });

  return apiSuccess(
    {
      bucket: "ethics-docs",
      ...signed,
      isPublic: false,
    },
    201,
    { isMock: signed.isMock },
  );
}
