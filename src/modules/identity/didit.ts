import crypto from "node:crypto";
import {
  isValidThaiNationalId,
  normalizeBirthdateToIso,
  normalizeThaiNationalId,
  type RawVerifiedIdentityClaims,
} from "./data-minimization";

export const DEFAULT_DIDIT_API_BASE_URL = "https://verification.didit.me";
export const DIDIT_WEBHOOK_MAX_AGE_SECONDS = 300;

type EnvSource = Readonly<Record<string, string | undefined>>;

export type DiditNormalizedOutcome =
  | "verified"
  | "pending"
  | "manual_review"
  | "rejected"
  | "expired";

export type DiditRejectionReason =
  | "age_below_minimum"
  | "duplicate_identity_detected"
  | "liveness_failed"
  | "face_mismatch"
  | "document_unreadable"
  | "provider_declined"
  | "session_expired"
  | "verification_failed";

export interface DiditConfig {
  apiKey: string;
  workflowId: string;
  webhookSecret: string;
  webhookSecretPrevious?: string;
  apiBaseUrl: string;
}

export interface CreateDiditSessionInput {
  userId: string;
  callbackUrl: string;
  language?: string;
}

export interface CreateDiditSessionResult {
  sessionId: string;
  verificationUrl: string;
  status: string;
}

export interface ParsedDiditDecision {
  sessionId: string | null;
  vendorData: string | null;
  providerStatus: string;
  outcome: DiditNormalizedOutcome;
  rejectionReason: DiditRejectionReason | null;
  /** Transient raw claims held ONLY in memory for immediate PDPA minimization. Never persisted or logged. */
  claims: RawVerifiedIdentityClaims | null;
}

const SAFE_SESSION_ID_REGEX = /^[A-Za-z0-9._-]{4,128}$/;

function clean(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

function isValidHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" && !parsed.hostname.endsWith(".invalid");
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

export function readDiditConfig(source: EnvSource = process.env): DiditConfig | null {
  const apiKey = clean(source.DIDIT_API_KEY);
  const workflowId = clean(source.DIDIT_WORKFLOW_ID);
  const webhookSecret = clean(source.DIDIT_WEBHOOK_SECRET);
  const webhookSecretPrevious = clean(source.DIDIT_WEBHOOK_SECRET_PREVIOUS);
  const rawBase = clean(source.DIDIT_API_BASE_URL) ?? DEFAULT_DIDIT_API_BASE_URL;

  if (!apiKey || !workflowId || !webhookSecret) {
    return null;
  }
  if (!isValidHttpsUrl(rawBase)) {
    return null;
  }

  return {
    apiKey,
    workflowId,
    webhookSecret,
    ...(webhookSecretPrevious ? { webhookSecretPrevious } : {}),
    apiBaseUrl: rawBase.replace(/\/+$/, ""),
  };
}

/**
 * Recursively serializes a JSON value into Didit v3 canonical form:
 * - Object keys sorted lexicographically at every depth
 * - Compact separators (`:` and `,` with zero extra whitespace)
 * - Unicode preserved as raw UTF-8 (no ASCII escaping)
 * - Whole-valued finite numbers emitted as integers (JS standard JSON.stringify behavior)
 */
export function canonicalizeDiditJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    const parts = value.map((item) =>
      item === undefined ? "null" : canonicalizeDiditJson(item),
    );
    return `[${parts.join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  const entries: string[] = [];
  for (const key of sortedKeys) {
    const val = record[key];
    if (val === undefined) continue;
    entries.push(`${JSON.stringify(key)}:${canonicalizeDiditJson(val)}`);
  }
  return `{${entries.join(",")}}`;
}

function timingSafeHexEqual(received: string, expected: string): boolean {
  const a = Buffer.from(received.trim().toLowerCase(), "utf8");
  const b = Buffer.from(expected.trim().toLowerCase(), "utf8");
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies Didit v3 webhook authenticity using `X-Timestamp` replay protection (<= 300s)
 * and `X-Signature-V2` canonical sorted Unicode-preserved JSON HMAC-SHA256 with `crypto.timingSafeEqual`.
 */
export function verifyDiditWebhookSignature(input: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  previousSignatureHeader?: string | null;
  timestampHeader: string | null | undefined;
  secret: string;
  previousSecret?: string;
  nowSeconds?: number;
  maxAgeSeconds?: number;
}):
  | { valid: true; payload: Record<string, unknown> }
  | { valid: false; reason: string } {
  const secret = input.secret.trim();
  const signature = input.signatureHeader?.trim();
  const timestampRaw = input.timestampHeader?.trim();

  if (!secret || !signature || !timestampRaw) {
    return { valid: false, reason: "missing_signature_headers" };
  }

  if (!/^\d+$/.test(timestampRaw)) {
    return { valid: false, reason: "invalid_timestamp" };
  }

  const timestampSeconds = Number(timestampRaw);
  const nowSeconds = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxAgeSeconds = input.maxAgeSeconds ?? DIDIT_WEBHOOK_MAX_AGE_SECONDS;
  if (
    !Number.isSafeInteger(timestampSeconds) ||
    Math.abs(nowSeconds - timestampSeconds) > maxAgeSeconds
  ) {
    return { valid: false, reason: "timestamp_out_of_range" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(input.rawBody);
  } catch {
    return { valid: false, reason: "invalid_json_payload" };
  }

  if (!isRecord(parsed)) {
    return { valid: false, reason: "invalid_json_payload" };
  }

  const canonical = canonicalizeDiditJson(parsed);
  const compute = (key: string) =>
    crypto.createHmac("sha256", key).update(canonical, "utf8").digest("hex");

  const expected = compute(secret);
  let matches = timingSafeHexEqual(signature, expected);

  if (!matches && input.previousSecret?.trim() && input.previousSignatureHeader?.trim()) {
    const prevExpected = compute(input.previousSecret.trim());
    matches = timingSafeHexEqual(input.previousSignatureHeader, prevExpected);
  }

  if (!matches) {
    return { valid: false, reason: "invalid_signature" };
  }

  return { valid: true, payload: parsed };
}

/**
 * Initiates a hosted KYC session via Didit v3 API (`POST /v3/session/`).
 */
export async function createDiditSession(
  config: DiditConfig,
  input: CreateDiditSessionInput,
  fetchImpl: typeof fetch = fetch,
): Promise<CreateDiditSessionResult> {
  const payload: Record<string, string> = {
    workflow_id: config.workflowId,
    vendor_data: input.userId,
    callback: input.callbackUrl,
  };
  if (input.language?.trim()) {
    payload.language = input.language.trim();
  }

  const response = await fetchImpl(`${config.apiBaseUrl}/v3/session/`, {
    method: "POST",
    headers: {
      "x-api-key": config.apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(`didit_session_create_failed:${response.status}`);
  }

  const body: unknown = await response.json().catch(() => null);
  if (!isRecord(body)) {
    throw new Error("didit_session_invalid_response");
  }

  const sessionId = asString(body.session_id);
  const verificationUrl = asString(body.url);
  const status = asString(body.status) ?? "Not Started";

  if (!sessionId || !verificationUrl || !isValidHttpsUrl(verificationUrl)) {
    throw new Error("didit_session_missing_fields");
  }

  return {
    sessionId,
    verificationUrl,
    status,
  };
}

/**
 * Fetches the authoritative session decision server-to-server from Didit v3
 * (`GET /v3/session/{sessionId}/decision/`).
 */
export async function fetchDiditDecision(
  config: DiditConfig,
  sessionId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  const cleanId = sessionId.trim();
  if (!SAFE_SESSION_ID_REGEX.test(cleanId)) {
    throw new Error("invalid_didit_session_id");
  }

  const response = await fetchImpl(
    `${config.apiBaseUrl}/v3/session/${encodeURIComponent(cleanId)}/decision/`,
    {
      method: "GET",
      headers: {
        "x-api-key": config.apiKey,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15_000),
    },
  );

  if (!response.ok) {
    throw new Error(`didit_decision_fetch_failed:${response.status}`);
  }

  const body: unknown = await response.json().catch(() => null);
  if (!isRecord(body)) {
    throw new Error("didit_decision_invalid_response");
  }

  return body;
}

function mapProviderStatusToOutcome(rawStatus: string): DiditNormalizedOutcome {
  const normalized = rawStatus.trim().toLowerCase();
  if (normalized === "approved") return "verified";
  if (normalized === "declined") return "rejected";
  if (normalized === "in review" || normalized === "manual review" || normalized === "review") {
    return "manual_review";
  }
  if (normalized === "expired" || normalized === "abandoned") {
    return "expired";
  }
  return "pending";
}

function pickFirstBlock(
  container: Record<string, unknown>,
  singleKeys: readonly string[],
  arrayKeys: readonly string[],
): Record<string, unknown> | null {
  for (const key of singleKeys) {
    const val = container[key];
    if (isRecord(val)) return val;
  }
  for (const key of arrayKeys) {
    const val = container[key];
    if (Array.isArray(val)) {
      const records = val.filter(isRecord);
      if (records.length === 0) continue;
      const approved = records.find(
        (item) => asString(item.status)?.toLowerCase() === "approved",
      );
      return approved ?? records[0];
    }
  }
  return null;
}

function extractBestNationalId(idBlock: Record<string, unknown> | null): string | undefined {
  if (!idBlock) return undefined;
  const candidates = [
    asString(idBlock.personal_number),
    asString(idBlock.document_number),
    asString(idBlock.id_number),
  ].filter((v): v is string => Boolean(v));

  for (const candidate of candidates) {
    if (isValidThaiNationalId(candidate)) {
      return normalizeThaiNationalId(candidate) ?? undefined;
    }
  }
  for (const candidate of candidates) {
    const normalized = normalizeThaiNationalId(candidate);
    if (normalized) return normalized;
  }
  return undefined;
}

/**
 * Parses a Didit v3 decision or webhook payload into a normalized outcome and transient claims.
 * Supports both standalone object fields (`id_verification`, `liveness`/`passive_liveness`, `face_match`)
 * and v3 workflow array fields (`id_verifications[]`, `liveness_checks[]`, `face_matches[]`).
 */
export function parseDiditDecision(payload: Record<string, unknown>): ParsedDiditDecision {
  const decisionObj = isRecord(payload.decision) ? payload.decision : payload;
  const sessionId =
    asString(payload.session_id) ??
    asString(decisionObj.session_id) ??
    asString(payload.request_id);
  const vendorData =
    asString(payload.vendor_data) ?? asString(decisionObj.vendor_data);
  const providerStatus =
    asString(payload.status) ?? asString(decisionObj.status) ?? "Not Started";

  let outcome = mapProviderStatusToOutcome(providerStatus);

  const idBlock = pickFirstBlock(
    decisionObj,
    ["id_verification"],
    ["id_verifications"],
  );
  const livenessBlock = pickFirstBlock(
    decisionObj,
    ["liveness", "passive_liveness"],
    ["liveness_checks"],
  );
  const faceMatchBlock = pickFirstBlock(
    decisionObj,
    ["face_match"],
    ["face_matches"],
  );

  const idStatus = asString(idBlock?.status)?.toLowerCase() ?? null;
  const livenessStatus = asString(livenessBlock?.status)?.toLowerCase() ?? null;
  const faceMatchStatus = asString(faceMatchBlock?.status)?.toLowerCase() ?? null;

  let rejectionReason: DiditRejectionReason | null = null;

  if (livenessStatus === "declined") {
    rejectionReason = "liveness_failed";
  } else if (faceMatchStatus === "declined") {
    rejectionReason = "face_mismatch";
  } else if (idStatus === "declined") {
    rejectionReason = "document_unreadable";
  }

  if (outcome === "verified" && rejectionReason) {
    outcome = "rejected";
  } else if (outcome === "rejected" && !rejectionReason) {
    rejectionReason = "provider_declined";
  } else if (outcome === "expired") {
    rejectionReason = "session_expired";
  }

  if (outcome !== "verified") {
    return {
      sessionId,
      vendorData,
      providerStatus,
      outcome,
      rejectionReason,
      claims: null,
    };
  }

  const birthdate = normalizeBirthdateToIso(asString(idBlock?.date_of_birth));
  const nationalId = extractBestNationalId(idBlock);

  if (!sessionId) {
    return {
      sessionId: null,
      vendorData,
      providerStatus,
      outcome: "rejected",
      rejectionReason: "verification_failed",
      claims: null,
    };
  }

  // If no id_verification block exists at all (e.g., lightweight status webhook without nested decision),
  // return claims: null so caller knows to fetch the authoritative decision from Didit API.
  if (!idBlock) {
    return {
      sessionId,
      vendorData,
      providerStatus,
      outcome: "verified",
      rejectionReason: null,
      claims: null,
    };
  }

  if (!birthdate) {
    return {
      sessionId,
      vendorData,
      providerStatus,
      outcome: "rejected",
      rejectionReason: "document_unreadable",
      claims: null,
    };
  }

  return {
    sessionId,
    vendorData,
    providerStatus,
    outcome: "verified",
    rejectionReason: null,
    claims: {
      provider: "didit",
      providerSubject: sessionId,
      ...(nationalId ? { nationalId } : {}),
      birthdate,
    },
  };
}
