import crypto from "node:crypto";

/**
 * Derives a deterministic, project-scoped pseudonym from a respondent's global pseudonym_id
 * using HMAC-SHA256. Collectors can deduplicate respondents within a single project,
 * but two different projects can never correlate the same individual across surveys.
 *
 * Server-only (uses Node crypto — never import in Edge middleware or Client Components).
 */
export function deriveProjectScopedPseudonym(
  projectId: string,
  pseudonymId: string | null | undefined,
  explicitSecret?: string,
): string {
  if (!pseudonymId || typeof pseudonymId !== "string" || !pseudonymId.trim()) {
    return "anonymized";
  }

  const secret =
    explicitSecret ??
    process.env.PSEUDONYM_HMAC_SECRET ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    "tobdee-pseudonym-domain-v1";

  const digest = crypto
    .createHmac("sha256", secret)
    .update(`project:${projectId}:respondent:${pseudonymId.trim()}`)
    .digest("hex")
    .slice(0, 24);

  return `rsp_${digest}`;
}
