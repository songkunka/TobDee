import crypto from "node:crypto";
import type { PaymentMethodType } from "./readiness";

export const DEFAULT_OMISE_API_BASE_URL = "https://api.omise.co";

const SAFE_CHARGE_ID_REGEX = /^[A-Za-z0-9_-]{4,128}$/;

type EnvSource = Readonly<Record<string, string | undefined>>;

export interface OmiseConfig {
  secretKey: string;
  publicKey?: string;
  webhookSecret?: string;
  apiBaseUrl: string;
}

export interface CreateOmiseTopupInput {
  projectId: string;
  userId: string;
  amountSatang: number;
  paymentMethod: PaymentMethodType;
  idempotencyKey: string;
  returnUri: string;
  cardToken?: string;
  description?: string;
}

export interface CreateOmiseTopupResult {
  provider: "omise";
  externalRef: string;
  paymentMethod: PaymentMethodType;
  amountSatang: number;
  currency: "THB";
  status: "pending" | "succeeded" | "failed";
  qrImageUrl: string | null;
  authorizeUri: string | null;
  expiresAt: string | null;
}

export interface OmiseReconciledCharge {
  chargeId: string;
  paid: boolean;
  status: string;
  amountSatang: number;
  currency: string;
  projectId: string | null;
  userId: string | null;
  idempotencyKey: string | null;
}

export type OmiseWebhookVerificationResult =
  | {
      valid: true;
      ignored?: false;
      eventKey: string;
      charge: OmiseReconciledCharge;
    }
  | {
      valid: true;
      ignored: true;
      eventKey: string;
      reason: string;
    }
  | {
      valid: false;
      status: 401 | 502;
      reason: string;
    };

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
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function buildBasicAuthHeader(secretKey: string): string {
  return `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`;
}

function timingSafeStringEqual(received: string, expected: string): boolean {
  const a = Buffer.from(received, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export function readOmiseConfig(
  source: EnvSource = process.env,
): OmiseConfig | null {
  const secretKey = clean(source.OMISE_SECRET_KEY);
  const publicKey = clean(source.OMISE_PUBLIC_KEY);
  const webhookSecret = clean(source.OMISE_WEBHOOK_SECRET);
  const rawBase = clean(source.OMISE_API_BASE_URL) ?? DEFAULT_OMISE_API_BASE_URL;

  if (!secretKey) {
    return null;
  }
  if (!isValidHttpsUrl(rawBase)) {
    return null;
  }

  return {
    secretKey,
    ...(publicKey ? { publicKey } : {}),
    ...(webhookSecret ? { webhookSecret } : {}),
    apiBaseUrl: rawBase.replace(/\/+$/, ""),
  };
}

function extractQrImageUrl(container: Record<string, unknown> | null): string | null {
  if (!container) return null;
  const scannable = isRecord(container.scannable_code)
    ? container.scannable_code
    : null;
  const image = scannable && isRecord(scannable.image) ? scannable.image : null;
  const uri = asString(image?.download_uri);
  if (!uri || !isValidHttpsUrl(uri)) return null;
  return uri;
}

/**
 * Creates a live Omise / Opn Thailand top-up charge in THB satang:
 * - `promptpay`: creates `POST /sources` (`type=promptpay`) then `POST /charges` returning QR image URL.
 * - `card`: creates `POST /charges` using `card` token and `return_uri`.
 */
export async function createOmiseTopupCharge(
  config: OmiseConfig,
  input: CreateOmiseTopupInput,
  fetchImpl: typeof fetch = fetch,
): Promise<CreateOmiseTopupResult> {
  if (!Number.isInteger(input.amountSatang) || input.amountSatang <= 0) {
    throw new Error("omise_invalid_amount_satang");
  }
  if (!input.idempotencyKey.trim()) {
    throw new Error("omise_idempotency_key_required");
  }

  const authHeader = buildBasicAuthHeader(config.secretKey);
  let sourceId: string | null = null;
  let sourceQrImageUrl: string | null = null;
  let sourceExpiresAt: string | null = null;

  if (input.paymentMethod === "promptpay") {
    const sourceParams = new URLSearchParams();
    sourceParams.set("amount", String(input.amountSatang));
    sourceParams.set("currency", "THB");
    sourceParams.set("type", "promptpay");

    const sourceResp = await fetchImpl(`${config.apiBaseUrl}/sources`, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: sourceParams.toString(),
      signal: AbortSignal.timeout(15_000),
    });

    if (!sourceResp.ok) {
      throw new Error(`omise_source_create_failed:${sourceResp.status}`);
    }

    const sourceBody: unknown = await sourceResp.json().catch(() => null);
    if (!isRecord(sourceBody)) {
      throw new Error("omise_source_invalid_response");
    }

    sourceId = asString(sourceBody.id);
    if (!sourceId) {
      throw new Error("omise_source_missing_id");
    }
    sourceQrImageUrl = extractQrImageUrl(sourceBody);
    sourceExpiresAt = asString(sourceBody.expires_at);
  } else {
    if (!input.cardToken?.trim()) {
      throw new Error("omise_card_token_required");
    }
  }

  const chargeParams = new URLSearchParams();
  chargeParams.set("amount", String(input.amountSatang));
  chargeParams.set("currency", "THB");
  chargeParams.set("return_uri", input.returnUri);
  chargeParams.set(
    "description",
    input.description?.trim() || `เติมงบโครงการ ${input.projectId}`,
  );
  chargeParams.set("metadata[project_id]", input.projectId);
  chargeParams.set("metadata[user_id]", input.userId);
  chargeParams.set("metadata[idempotency_key]", input.idempotencyKey);
  chargeParams.set("metadata[payment_method]", input.paymentMethod);

  if (input.paymentMethod === "promptpay" && sourceId) {
    chargeParams.set("source", sourceId);
  } else if (input.cardToken?.trim()) {
    chargeParams.set("card", input.cardToken.trim());
  }

  const chargeResp = await fetchImpl(`${config.apiBaseUrl}/charges`, {
    method: "POST",
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: chargeParams.toString(),
    signal: AbortSignal.timeout(15_000),
  });

  if (!chargeResp.ok) {
    throw new Error(`omise_charge_create_failed:${chargeResp.status}`);
  }

  const chargeBody: unknown = await chargeResp.json().catch(() => null);
  if (!isRecord(chargeBody)) {
    throw new Error("omise_charge_invalid_response");
  }

  const chargeId = asString(chargeBody.id);
  if (!chargeId) {
    throw new Error("omise_charge_missing_id");
  }

  const chargeSource = isRecord(chargeBody.source) ? chargeBody.source : null;
  const qrImageUrl = extractQrImageUrl(chargeSource) ?? sourceQrImageUrl;
  const rawAuthorizeUri = asString(chargeBody.authorize_uri);
  const authorizeUri =
    rawAuthorizeUri && isValidHttpsUrl(rawAuthorizeUri) ? rawAuthorizeUri : null;
  const expiresAt =
    asString(chargeBody.expires_at) ??
    asString(chargeSource?.expires_at) ??
    sourceExpiresAt;

  const rawStatus = asString(chargeBody.status)?.toLowerCase() ?? "pending";
  const status: "pending" | "succeeded" | "failed" =
    chargeBody.paid === true && rawStatus === "successful"
      ? "succeeded"
      : rawStatus === "failed" || rawStatus === "expired"
        ? "failed"
        : "pending";

  return {
    provider: "omise",
    externalRef: chargeId,
    paymentMethod: input.paymentMethod,
    amountSatang: input.amountSatang,
    currency: "THB",
    status,
    qrImageUrl,
    authorizeUri,
    expiresAt,
  };
}

/**
 * Authoritatively fetches a charge server-to-server from Omise (`GET /charges/{chargeId}`).
 */
export async function fetchOmiseCharge(
  config: OmiseConfig,
  chargeId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<OmiseReconciledCharge> {
  const cleanId = chargeId.trim();
  if (!SAFE_CHARGE_ID_REGEX.test(cleanId)) {
    throw new Error("invalid_omise_charge_id");
  }

  const response = await fetchImpl(
    `${config.apiBaseUrl}/charges/${encodeURIComponent(cleanId)}`,
    {
      method: "GET",
      headers: {
        Authorization: buildBasicAuthHeader(config.secretKey),
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15_000),
    },
  );

  if (!response.ok) {
    throw new Error(`omise_charge_fetch_failed:${response.status}`);
  }

  const body: unknown = await response.json().catch(() => null);
  if (!isRecord(body)) {
    throw new Error("omise_charge_invalid_response");
  }

  const fetchedId = asString(body.id) ?? cleanId;
  const amountSatang =
    typeof body.amount === "number" && Number.isInteger(body.amount)
      ? body.amount
      : 0;
  const currency = asString(body.currency) ?? "";
  const status = asString(body.status) ?? "unknown";
  const metadata = isRecord(body.metadata) ? body.metadata : {};

  return {
    chargeId: fetchedId,
    paid: body.paid === true,
    status,
    amountSatang,
    currency,
    projectId: asString(metadata.project_id),
    userId: asString(metadata.user_id),
    idempotencyKey: asString(metadata.idempotency_key),
  };
}

export function isOmiseChargeSettledThb(charge: OmiseReconciledCharge): boolean {
  return (
    charge.paid === true &&
    charge.status.toLowerCase() === "successful" &&
    charge.currency.toLowerCase() === "thb" &&
    Number.isInteger(charge.amountSatang) &&
    charge.amountSatang > 0
  );
}

/**
 * Verifies optional shared secret and webhook payload structure (`charge.complete`),
 * then ALWAYS performs authoritative server-to-server reconciliation via `GET /charges/{chargeId}`
 * before allowing any ledger credit.
 */
export async function verifyOmiseWebhookAndFetchCharge(input: {
  config: OmiseConfig;
  rawBody: string;
  sharedSecretHeader?: string | null;
  sharedSecretQuery?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<OmiseWebhookVerificationResult> {
  const configuredSecret = input.config.webhookSecret?.trim();
  if (configuredSecret) {
    const provided =
      input.sharedSecretHeader?.trim() || input.sharedSecretQuery?.trim() || "";
    if (!provided || !timingSafeStringEqual(provided, configuredSecret)) {
      return {
        valid: false,
        status: 401,
        reason: "invalid_webhook_secret",
      };
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(input.rawBody);
  } catch {
    return {
      valid: false,
      status: 401,
      reason: "invalid_json_payload",
    };
  }

  if (!isRecord(parsed)) {
    return {
      valid: false,
      status: 401,
      reason: "invalid_webhook_payload",
    };
  }

  const eventKey = asString(parsed.key);
  const data = isRecord(parsed.data) ? parsed.data : null;

  if (!eventKey || !data) {
    return {
      valid: false,
      status: 401,
      reason: "invalid_webhook_payload",
    };
  }

  if (eventKey !== "charge.complete") {
    return {
      valid: true,
      ignored: true,
      eventKey,
      reason: "ignored_event_type",
    };
  }

  const chargeId = asString(data.id);
  if (!chargeId || !SAFE_CHARGE_ID_REGEX.test(chargeId)) {
    return {
      valid: false,
      status: 401,
      reason: "missing_or_invalid_charge_id",
    };
  }

  try {
    const charge = await fetchOmiseCharge(
      input.config,
      chargeId,
      input.fetchImpl ?? fetch,
    );
    return {
      valid: true,
      eventKey,
      charge,
    };
  } catch {
    return {
      valid: false,
      status: 502,
      reason: "omise_charge_reconciliation_failed",
    };
  }
}
