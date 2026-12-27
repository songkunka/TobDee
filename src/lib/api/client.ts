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

export interface ApiRequestOptions extends RequestInit {
  /** Optional request timeout in milliseconds; aborts and returns ERR_TIMEOUT when exceeded. */
  timeoutMs?: number;
}

export async function apiRequest<T>(
  path: string,
  init?: ApiRequestOptions,
): Promise<ApiResponse<T>> {
  const { timeoutMs, signal: externalSignal, ...fetchInit } = init ?? {};
  const controller = timeoutMs && timeoutMs > 0 ? new AbortController() : null;
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const onExternalAbort = () => {
    controller?.abort();
  };

  if (controller) {
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener("abort", onExternalAbort, { once: true });
      }
    }
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  try {
    const res = await fetch(path, {
      ...fetchInit,
      signal: controller ? controller.signal : externalSignal,
      headers: {
        "Content-Type": "application/json",
        ...(fetchInit.headers ?? {}),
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
    if (timedOut) {
      return {
        ok: false,
        error: {
          code: "ERR_TIMEOUT",
          messageKey: "errors.timeout",
          details: { timeoutMs },
        },
      };
    }
    return {
      ok: false,
      error: {
        code: "ERR_NETWORK",
        messageKey: "errors.network",
      },
    };
  } finally {
    if (timer !== null) clearTimeout(timer);
    if (controller && externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export const DRAFT_STORAGE_KEYS = {
  respondent: "tobdee_preview_respondent_profile",
  researcher: "tobdee_preview_researcher_profile",
  roles: "tobdee_preview_roles",
} as const;
