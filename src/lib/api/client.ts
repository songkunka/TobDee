export interface ApiSuccessEnvelope<T> {
  ok: true;
  data: T;
  meta?: { isMock?: boolean; mode?: "sandbox" | "live" };
}

export interface ApiErrorEnvelope {
  ok: false;
  error: {
    code: string;
    messageKey: string;
    details?: Record<string, unknown>;
  };
}

export type ApiResponse<T> = ApiSuccessEnvelope<T> | ApiErrorEnvelope;

export async function apiRequest<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiResponse<T>> {
  try {
    const res = await fetch(path, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
    });

    const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
    if (json && typeof json === "object" && "ok" in json) {
      return json;
    }

    return {
      ok: false,
      error: {
        code: "ERR_INTERNAL_ERROR",
        messageKey: "errors.internal_error",
        details: { status: res.status },
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "ERR_NETWORK",
        messageKey: "errors.network",
      },
    };
  }
}

export const DRAFT_STORAGE_KEYS = {
  respondent: "tobdee_preview_respondent_profile",
  researcher: "tobdee_preview_researcher_profile",
  roles: "tobdee_preview_roles",
} as const;
