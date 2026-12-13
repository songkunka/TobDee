import { NextResponse } from "next/server";
import { ERROR_MESSAGE_KEYS, type ErrorCode } from "@/lib/i18n/errors";

export interface ApiMeta {
  isMock?: boolean;
  mode?: "sandbox" | "live";
}

export function apiSuccess<T>(data: T, status = 200, meta?: ApiMeta) {
  return NextResponse.json(
    {
      ok: true as const,
      data,
      ...(meta ? { meta } : {}),
    },
    { status },
  );
}

export function apiError(
  code: ErrorCode,
  status: number,
  details?: Record<string, unknown>,
) {
  return NextResponse.json(
    {
      ok: false as const,
      error: {
        code,
        messageKey: ERROR_MESSAGE_KEYS[code],
        ...(details ? { details } : {}),
      },
    },
    { status },
  );
}
