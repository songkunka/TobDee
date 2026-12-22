import crypto from "node:crypto";

/**
 * Constant-time Bearer token check for scheduled cron invocations.
 * Compares SHA-256 digests so secret length never leaks via timing side channels.
 * Server-only (uses Node crypto — never import in Edge middleware or Client Components).
 */
export function verifyCronSecret(
  authorizationHeader: string | null | undefined,
  expectedSecret: string | null | undefined,
): boolean {
  if (
    typeof authorizationHeader !== "string" ||
    typeof expectedSecret !== "string"
  ) {
    return false;
  }

  const secret = expectedSecret.trim();
  if (secret.length < 16) {
    return false;
  }

  const match = /^Bearer\s+(\S+)$/i.exec(authorizationHeader.trim());
  if (!match) {
    return false;
  }

  const providedHash = crypto.createHash("sha256").update(match[1]).digest();
  const expectedHash = crypto.createHash("sha256").update(secret).digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
}
