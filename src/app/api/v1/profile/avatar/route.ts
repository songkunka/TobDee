import { runtimePolicy } from "@/lib/env";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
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

function readAvatarPath(userMetadata: unknown, userId: string): string | null {
  if (!userMetadata || typeof userMetadata !== "object") return null;
  const raw = (userMetadata as Record<string, unknown>).avatar_path;
  if (typeof raw !== "string" || !raw.startsWith(`${userId}/`)) return null;
  if (raw.includes("..")) return null;
  return raw;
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

  const avatarPath = readAvatarPath(user.user_metadata, user.id);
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

  const prevPath = readAvatarPath(user.user_metadata, user.id);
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

  if (prevPath && prevPath !== nextPath) {
    await admin.storage.from(AVATAR_BUCKET).remove([prevPath]).catch(() => null);
  }

  const ts = Date.now();
  const { error: metaError } = await supabase.auth.updateUser({
    data: {
      avatar_path: nextPath,
      avatar_updated_at: ts,
    },
  });

  if (metaError) {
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

  const prevPath = readAvatarPath(user.user_metadata, user.id);
  if (prevPath) {
    await admin.storage.from(AVATAR_BUCKET).remove([prevPath]).catch(() => null);
  }

  const { error: metaError } = await supabase.auth.updateUser({
    data: {
      avatar_path: null,
      avatar_updated_at: null,
    },
  });

  if (metaError) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  return apiSuccess({ avatarUrl: null });
}
