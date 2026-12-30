/**
 * Shared P0 & P1 security validation, neutralization, and CSRF helpers.
 * Pure functions — zero side effects, directly unit-testable.
 */

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SPREADSHEET_FORMULA_PREFIX = /^[\s\u0000-\u001F]*[=+\-@]|^[\t\r]/;
const IDEMPOTENCY_KEY_ALLOWED = /^[A-Za-z0-9._:-]{1,100}$/;

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const MULTIPART_UPLOAD_ROUTES = new Set([
  "/api/v1/profile/avatar",
  "/api/v1/identity/iapp/verify",
]);
const SIGNED_WEBHOOK_ROUTES = new Set([
  "/api/v1/identity/webhooks/didit",
  "/api/v1/payment/webhooks/stripe",
  "/api/v1/payment/webhooks/omise",
]);

const ETHICS_EXTENSIONS_BY_MIME: Record<string, readonly string[]> = {
  "application/pdf": ["pdf"],
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
};

/**
 * Neutralizes CSV / Excel formula injection (DDE / HYPERLINK / IMPORTXML)
 * by prefixing a single quote whenever a string starts with formula triggers,
 * including after leading whitespace or control characters.
 */
export function neutralizeSpreadsheetCell(value: unknown): string {
  const raw =
    value === null || value === undefined
      ? ""
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);

  if (raw.length === 0) return "";
  return SPREADSHEET_FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
}

/**
 * Strictly validates a private avatar storage path.
 * Rejects percent-encoding (%2e%2e), path traversal, extra path segments,
 * and any userId mismatch.
 */
export function isStrictAvatarPath(
  rawPath: unknown,
  userId: string,
): rawPath is string {
  if (typeof rawPath !== "string" || !UUID_REGEX.test(userId)) {
    return false;
  }
  const exact = new RegExp(`^${userId}/avatar\\.(webp|jpg|png)$`);
  return exact.test(rawPath);
}

/**
 * Strictly validates an ethics document storage path against its project UUID.
 */
export function isStrictEthicsDocPath(
  rawPath: unknown,
  projectId: string,
): rawPath is string {
  if (typeof rawPath !== "string" || !UUID_REGEX.test(projectId)) {
    return false;
  }
  const exact = new RegExp(
    `^${projectId}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(pdf|png|jpe?g)$`,
    "i",
  );
  return exact.test(rawPath);
}

/**
 * Verifies that an uploaded ethics document extension matches its declared MIME type.
 */
export function isMatchingEthicsExtension(
  mimeType: string,
  extension: string,
): boolean {
  const allowed = ETHICS_EXTENSIONS_BY_MIME[mimeType];
  if (!allowed) return false;
  return allowed.includes(extension.toLowerCase());
}

/**
 * Verifies file magic bytes for ethics documents (PDF, PNG, JPEG).
 */
export function matchesDocumentMagicBytes(
  buf: Uint8Array,
  mimeType: string,
): boolean {
  if (mimeType === "application/pdf") {
    return (
      buf.length >= 5 &&
      buf[0] === 0x25 && // %
      buf[1] === 0x50 && // P
      buf[2] === 0x44 && // D
      buf[3] === 0x46 && // F
      buf[4] === 0x2d // -
    );
  }
  if (mimeType === "image/png") {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mimeType === "image/jpeg") {
    return (
      buf.length >= 3 &&
      buf[0] === 0xff &&
      buf[1] === 0xd8 &&
      buf[2] === 0xff
    );
  }
  return false;
}

/**
 * Namespaces a client-supplied Idempotency-Key under the authenticated userId
 * (or scope UUID such as projectId) so principals can never collide or hijack records.
 */
export function buildScopedIdempotencyKey(
  scopeId: string,
  rawHeader: string | null | undefined,
): string | null {
  if (!UUID_REGEX.test(scopeId) || typeof rawHeader !== "string") {
    return null;
  }
  const trimmed = rawHeader.trim();
  if (!IDEMPOTENCY_KEY_ALLOWED.test(trimmed)) {
    return null;
  }
  return `${scopeId}:${trimmed}`;
}

/**
 * Determines whether auth session cookies should enforce the `Secure` attribute.
 * Always true on HTTPS deployments and hosted production; false only on local HTTP loopback.
 */
export function shouldUseSecureCookies(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const siteUrl = env.NEXT_PUBLIC_SITE_URL?.trim() ?? "";
  if (siteUrl.startsWith("https://")) return true;
  if (
    siteUrl.startsWith("http://localhost") ||
    siteUrl.startsWith("http://127.0.0.1")
  ) {
    return false;
  }
  return env.APP_ENV === "production";
}

/**
 * Validates same-origin CSRF defenses for cookie-authenticated mutating API requests.
 * Requests carrying a non-ambient `Authorization: Bearer` header are exempt.
 */
export function validateApiMutationCsrf(input: {
  method: string;
  pathname: string;
  authorization?: string | null;
  origin?: string | null;
  secFetchSite?: string | null;
  contentType?: string | null;
  requestOrigin: string;
  configuredSiteUrl?: string | null;
}): { ok: true } | { ok: false; reason: string } {
  const method = input.method.toUpperCase();
  if (!MUTATING_METHODS.has(method)) {
    return { ok: true };
  }

  // Non-ambient Bearer token requests (e.g. mobile clients) are not vulnerable to cookie CSRF.
  if (input.authorization && /^Bearer\s+\S+/i.test(input.authorization.trim())) {
    return { ok: true };
  }

  // Server-to-server HMAC-signed webhook endpoints authenticate via cryptographic signatures,
  // not browser cookies. Exempt Origin/Sec-Fetch-Site while still requiring JSON when Content-Type is sent.
  if (method === "POST" && SIGNED_WEBHOOK_ROUTES.has(input.pathname)) {
    const rawCt = input.contentType?.trim().toLowerCase() ?? "";
    if (rawCt.length > 0 && !rawCt.startsWith("application/json")) {
      return { ok: false, reason: "csrf_unsupported_content_type" };
    }
    return { ok: true };
  }

  const secFetchSite = input.secFetchSite?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return { ok: false, reason: "csrf_cross_site_blocked" };
  }

  const allowedOrigins = new Set<string>();
  try {
    allowedOrigins.add(new URL(input.requestOrigin).origin);
  } catch {
    // Ignore malformed request origin
  }
  if (input.configuredSiteUrl) {
    try {
      allowedOrigins.add(new URL(input.configuredSiteUrl).origin);
    } catch {
      // Ignore malformed configured site url
    }
  }

  const origin = input.origin?.trim();
  if (origin) {
    if (!allowedOrigins.has(origin)) {
      return { ok: false, reason: "csrf_origin_mismatch" };
    }
  }

  // Reject simple-request content types (text/plain, form-urlencoded) on JSON API routes.
  const rawCt = input.contentType?.trim().toLowerCase() ?? "";
  const isMultipartRoute =
    method === "POST" && MULTIPART_UPLOAD_ROUTES.has(input.pathname);

  if (rawCt.length > 0) {
    const isJson = rawCt.startsWith("application/json");
    const isAllowedMultipart =
      isMultipartRoute && rawCt.startsWith("multipart/form-data");
    if (!isJson && !isAllowedMultipart) {
      return { ok: false, reason: "csrf_unsupported_content_type" };
    }
  }

  return { ok: true };
}

/**
 * Resolves the canonical origin for server-generated redirects (e.g. /auth/callback).
 * Anchors to configured NEXT_PUBLIC_SITE_URL when valid so spoofed Host / X-Forwarded-Host
 * headers can never hijack redirects.
 */
export function resolveCanonicalOrigin(
  requestUrl: string,
  configuredSiteUrl?: string | null,
): string {
  const configured = configuredSiteUrl?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
      // Fall through to request origin
    }
  }
  return new URL(requestUrl).origin;
}

/**
 * Validates a client-supplied callbackUrl (e.g. KYC session redirect).
 * Only permits https: (or http: loopback) matching the canonical site origin,
 * blocking javascript:, data:, and external phishing origins.
 */
export function resolveSafeCallbackUrl(
  rawUrl: string | null | undefined,
  configuredSiteUrl?: string | null,
  requestOrigin?: string | null,
): string | null {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  const isLoopbackHttp =
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
  if (parsed.protocol !== "https:" && !isLoopbackHttp) {
    return null;
  }

  const allowedOrigins = new Set<string>();
  if (configuredSiteUrl?.trim()) {
    try {
      allowedOrigins.add(new URL(configuredSiteUrl.trim()).origin);
    } catch {
      // Ignore invalid env value
    }
  }
  if (requestOrigin?.trim()) {
    try {
      allowedOrigins.add(new URL(requestOrigin.trim()).origin);
    } catch {
      // Ignore invalid origin
    }
  }

  if (allowedOrigins.size === 0 || !allowedOrigins.has(parsed.origin)) {
    return null;
  }

  return parsed.toString();
}
