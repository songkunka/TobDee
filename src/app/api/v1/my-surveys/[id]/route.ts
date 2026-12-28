import { z } from "zod";
import { runtimePolicy } from '@/lib/env';
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { updateProjectSchema } from "@/modules/surveys/schemas";

const EDITABLE_STATUSES = new Set(["DRAFT", "NEEDS_REVISION"]);
const uuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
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

  if (!uuidSchema.safeParse(id).success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "invalid_project_id",
    });
  }

  const { data: project, error } = await supabase
    .from("research_projects")
    .select(
      "id, title, description, objective, category, status, is_first_project, risk_level, requires_ethics_approval, published_at, closed_at, created_at, updated_at",
    )
    .eq("id", id)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }
  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  return apiSuccess({ project });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!runtimePolicy().sandboxWrites) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  const { id } = await context.params;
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

  if (!uuidSchema.safeParse(id).success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "invalid_project_id",
    });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = updateProjectSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const { data: existing, error: fetchError } = await supabase
    .from("research_projects")
    .select("id, status")
    .eq("id", id)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (fetchError) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }
  if (!existing) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }
  if (!EDITABLE_STATUSES.has(existing.status as string)) {
    return apiError(ERROR_CODES.FORBIDDEN, 409, {
      reason: "project_not_editable_in_current_status",
      status: existing.status,
    });
  }

  let ethicsPatch: { requires_ethics_approval?: boolean } = {};
  if (parsed.data.category) {
    const { data: policy } = await supabase
      .from("ethics_policies")
      .select("requires_ec_irb, is_blocked_in_mvp")
      .eq("category", parsed.data.category)
      .maybeSingle();

    if (policy?.is_blocked_in_mvp) {
      return apiError(ERROR_CODES.ETHICS_REVIEW_REQUIRED, 422, {
        reason: "category_blocked_in_mvp",
        category: parsed.data.category,
      });
    }
    ethicsPatch = { requires_ethics_approval: Boolean(policy?.requires_ec_irb) };
  }

  const { data: updated, error } = await adminClient
    .from("research_projects")
    .update({
      ...parsed.data,
      ...ethicsPatch,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("owner_id", user.id)
    .select(
      "id, title, description, objective, category, researcher_type, institution_name, advisor_name, status, requires_ethics_approval, updated_at",
    )
    .single();

  if (error || !updated) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess({ project: updated });
}
