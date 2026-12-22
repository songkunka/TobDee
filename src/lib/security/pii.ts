const PROHIBITED_RESEARCHER_FIELDS = new Set([
  "user_id",
  "userId",
  "email",
  "phone",
  "phone_number",
  "birth_year",
  "birthYear",
  "birth_date",
  "birthDate",
  "avatar_path",
  "avatarPath",
  "legal_name",
  "legalName",
  "national_id",
  "nationalId",
  "provider_reference_hash",
  "duplicate_signal_hash",
  "account_ref_masked",
]);

const REDACTED_LOG_KEYS = new Set([
  "password",
  "token",
  "access_token",
  "refresh_token",
  "authorization",
  "cookie",
  "otp",
  "secret",
  "api_key",
  "service_role_key",
  ...PROHIBITED_RESEARCHER_FIELDS,
]);

/**
 * Removes direct-identifier fields from any object before returning to Researcher APIs.
 * Used as a defense-in-depth safeguard on top of SQL projection & RLS.
 */
export function stripDirectIdentifiers<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripDirectIdentifiers(item)) as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (PROHIBITED_RESEARCHER_FIELDS.has(key)) {
        continue;
      }
      out[key] = stripDirectIdentifiers(val);
    }
    return out as T;
  }
  return value;
}

/**
 * Redacts sensitive keys before writing metadata into audit_logs or application logs.
 */
export function sanitizeForAudit(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForAudit(item));
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_LOG_KEYS.has(key.toLowerCase()) || REDACTED_LOG_KEYS.has(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = sanitizeForAudit(val);
      }
    }
    return out;
  }
  return value;
}
