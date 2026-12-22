import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { createSupabaseServerClient } from "@/lib/supabase/v1";

const markReadSchema = z
  .object({
    id: z.string().uuid().optional(),
    markAll: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Boolean(v.id) || v.markAll === true, {
    message: "Either id or markAll is required",
  });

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

  const [{ data: rows, error: listErr }, { count: unreadCount }] =
    await Promise.all([
      supabase
        .from("notifications")
        .select("id, category, title, body, href, read_at, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .is("read_at", null),
    ]);

  if (listErr) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const response = apiSuccess({
    notifications: rows ?? [],
    unreadCount: unreadCount ?? 0,
  });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function PATCH(request: Request) {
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

  const body: unknown = await request.json().catch(() => null);
  const parsed = markReadSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400);
  }

  const nowIso = new Date().toISOString();
  if (parsed.data.markAll) {
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: nowIso })
      .eq("user_id", user.id)
      .is("read_at", null);
    if (error) return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  } else if (parsed.data.id) {
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: nowIso })
      .eq("id", parsed.data.id)
      .eq("user_id", user.id);
    if (error) return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess({ updatedAt: nowIso });
}
