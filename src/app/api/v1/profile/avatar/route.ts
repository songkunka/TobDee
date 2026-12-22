import { runtimePolicy } from "@/lib/env";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { isStrictAvatarPath } from "@/lib/security/hardening";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";

const AVATAR_BUCKET = "avatars";
const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_TYPES: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};

function matchesMagicBytes(buf: Uint8Array, mime: string): boolean {
  if (mime === "image/png") {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mime === "image/jpeg") {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "image/webp") {
    return (
      buf.length >= 12 &&
      buf[0] === 0x52 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x46 &&
      buf[8] === 0x57 &&
      buf[9] === 0x45 &&
      buf[10] === 0x42 &&
      buf[11] === 0x50
    );
  }
  return false;
}

function contentTypeForPath(path: string): string {
  if (path.endsWith(".png")) return "image/png";
  if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
  return "image/webp";
}

/**
 * Reads avatar_path prioritizing server-controlled sources:
 * 1) public.users.avatar_path
 * 2) user.app_metadata.avatar_path (service_role only, immutable by client)
 * 3) legacy user.user_metadata.avatar_path (only if passing strict regex)
 */
async function resolveTrustedAvatarPath(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  user: { id: string; app_metadata?: unknown; user_metadata?: unknown },
): Promise<string | null> {
  const { data: userRow } = await admin
    .from("users")
    .select("avatar_path")
    .eq("id", user.id)
    .maybeSingle();

  const dbPath = (userRow as { avatar_path?: unknown } | null)?.avatar_path;
  if (isStrictAvatarPath(dbPath, user.id)) {
    return dbPath;
  }

  const appMeta =
    user.app_metadata && typeof user.app_metadata === "object"
      ? (user.app_metadata as Record<string, unknown>)
      : {};
  if (isStrictAvatarPath(appMeta.avatar_path, user.id)) {
    return appMeta.avatar_path;
  }

  const userMeta =
    user.user_metadata && typeof user.user_metadata === "object"
      ? (user.user_metadata as Record<string, unknown>)
      : {};
  if (isStrictAvatarPath(userMeta.avatar_path, user.id)) {
    return userMeta.avatar_path;
  }

  return null;
}

async function persistTrustedAvatarPath(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  user: { id: string; app_metadata?: unknown; user_metadata?: unknown },
  nextPath: string | null,
  ts: number | null,
): Promise<boolean> {
  // Best-effort update on public.users (gracefully tolerates pre-migration schema).
  await admin
    .from("users")
    .update({
      avatar_path: nextPath,
      avatar_updated_at: ts ? new Date(ts).toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id)
    .then(() => null, () => null);

  const existingAppMeta =
    user.app_metadata && typeof user.app_metadata === "object"
      ? (user.app_metadata as Record<string, unknown>)
      : {};
  const existingUserMeta =
    user.user_metadata && typeof user.user_metadata === "object"
      ? (user.user_metadata as Record<string, unknown>)
      : {};

  // Use admin.updateUserById so both cookie AND Bearer-authenticated callers succeed,
  // and authoritative avatar_path lives in server-only app_metadata.
  const { error } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: {
      ...existingAppMeta,
      avatar_path: nextPath,
      avatar_updated_at: ts,
    },
    user_metadata: {
      ...existingUserMeta,
      avatar_path: nextPath,
      avatar_updated_at: ts,
    },
  });

  return !error;
}

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  }

  const avatarPath = await resolveTrustedAvatarPath(admin, user);
  if (!avatarPath) {
    return new Response(null, { status: 404 });
  }

  const { data, error } = await admin.storage
    .from(AVATAR_BUCKET)
    .download(avatarPath);
  if (error || !data) {
    return new Response(null, { status: 404 });
  }

  const buffer = await data.arrayBuffer();
  return new Response(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentTypeForPath(avatarPath),
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function POST(request: Request) {
  if (!runtimePolicy().accountWrites) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File)) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "missing_file",
    });
  }

  const ext = ALLOWED_TYPES[file.type];
  if (!ext || file.size <= 0 || file.size > MAX_AVATAR_BYTES) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "invalid_avatar_file",
    });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesMagicBytes(bytes, file.type)) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      reason: "invalid_image_signature",
    });
  }

  // Ensure private avatars bucket exists (no-op if already created).
  await admin.storage
    .createBucket(AVATAR_BUCKET, {
      public: false,
      fileSizeLimit: MAX_AVATAR_BYTES,
      allowedMimeTypes: Object.keys(ALLOWED_TYPES),
    })
    .catch(() => null);

  const prevPath = await resolveTrustedAvatarPath(admin, user);
  const nextPath = `${user.id}/avatar.${ext}`;

  const { error: uploadError } = await admin.storage
    .from(AVATAR_BUCKET)
    .upload(nextPath, bytes, {
      contentType: file.type,
      upsert: true,
    });

  if (uploadError) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  if (prevPath && prevPath !== nextPath && isStrictAvatarPath(prevPath, user.id)) {
    await admin.storage.from(AVATAR_BUCKET).remove([prevPath]).catch(() => null);
  }

  const ts = Date.now();
  const persisted = await persistTrustedAvatarPath(admin, user, nextPath, ts);
  if (!persisted) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess({
    avatarUrl: `/api/v1/profile/avatar?v=${ts}`,
  });
}

export async function DELETE() {
  if (!runtimePolicy().accountWrites) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  }

  const prevPath = await resolveTrustedAvatarPath(admin, user);
  if (prevPath && isStrictAvatarPath(prevPath, user.id)) {
    await admin.storage.from(AVATAR_BUCKET).remove([prevPath]).catch(() => null);
  }

  const persisted = await persistTrustedAvatarPath(admin, user, null, null);
  if (!persisted) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess({ avatarUrl: null });
}
