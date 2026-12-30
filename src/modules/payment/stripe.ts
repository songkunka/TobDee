import crypto from "node:crypto";
import type { PaymentMethodType } from "./readiness";

export const DEFAULT_STRIPE_API_BASE_URL = "https://api.stripe.com";
export const STRIPE_WEBHOOK_MAX_AGE_SECONDS = 300;

type EnvSource = Readonly<Record<string, string | undefined>>;

export interface StripeConfig {
  secretKey: string;
  webhookSecret: string;
  apiBaseUrl: string;
}

export interface CreateStripeTopupSessionInput {
  projectId: string;
  userId: string;
  amountSatang: number;
  paymentMethod: PaymentMethodType;
  idempotencyKey: string;
  successUrl: string;
  cancelUrl: string;
  projectTitle?: string;
}

export interface CreateStripeTopupSessionResult {
  provider: "stripe";
  externalRef: string;
  checkoutUrl: string;
  paymentMethod: PaymentMethodType;
  amountSatang: number;
  currency: "THB";
  expiresAt: string | null;
  status: "pending";
}

export interface ParsedStripeWebhookEvent {
  eventId: string;
  eventType: string;
  paid: boolean;
  externalRef: string | null;
  paymentIntentId: string | null;
  amountSatang: number | null;
  currency: string | null;
  projectId: string | null;
  userId: string | null;
  idempotencyKey: string | null;
}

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

function asPositiveInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }
  return null;
}

export function readStripeConfig(
  source: EnvSource = process.env,
): StripeConfig | null {
  const secretKey = clean(source.STRIPE_SECRET_KEY);
  const webhookSecret = clean(source.STRIPE_WEBHOOK_SECRET);
  const rawBase = clean(source.STRIPE_API_BASE_URL) ?? DEFAULT_STRIPE_API_BASE_URL;

  if (!secretKey || !webhookSecret) {
    return null;
  }
  if (!isValidHttpsUrl(rawBase)) {
    return null;
  }

  return {
    secretKey,
    webhookSecret,
    apiBaseUrl: rawBase.replace(/\/+$/, ""),
  };
}

/**
 * Creates a Stripe Thailand Checkout Session (`mode=payment`, `currency=thb`)
 * supporting `promptpay` and `card` in integer satang.
 */
export async function createStripeTopupSession(
  config: StripeConfig,
  input: CreateStripeTopupSessionInput,
  fetchImpl: typeof fetch = fetch,
): Promise<CreateStripeTopupSessionResult> {
  if (!Number.isInteger(input.amountSatang) || input.amountSatang <= 0) {
    throw new Error("stripe_invalid_amount_satang");
  }
  if (!input.idempotencyKey.trim()) {
    throw new Error("stripe_idempotency_key_required");
  }

  const productName = input.projectTitle?.trim()
    ? `เติมงบโครงการ: ${input.projectTitle.trim().slice(0, 100)}`
    : "เติมงบประมาณโครงการ TobDee";

  const params = new URLSearchParams();
  params.set("mode", "payment");
  params.set("currency", "thb");
  params.set("payment_method_types[0]", input.paymentMethod);
  params.set("line_items[0][quantity]", "1");
  params.set("line_items[0][price_data][currency]", "thb");
  params.set("line_items[0][price_data][unit_amount]", String(input.amountSatang));
  params.set("line_items[0][price_data][product_data][name]", productName);
  params.set("success_url", input.successUrl);
  params.set("cancel_url", input.cancelUrl);
  params.set("client_reference_id", input.projectId);
  params.set("metadata[project_id]", input.projectId);
  params.set("metadata[user_id]", input.userId);
  params.set("metadata[idempotency_key]", input.idempotencyKey);
  params.set("metadata[payment_method]", input.paymentMethod);
  params.set("payment_intent_data[metadata][project_id]", input.projectId);
  params.set("payment_intent_data[metadata][user_id]", input.userId);
  params.set("payment_intent_data[metadata][idempotency_key]", input.idempotencyKey);
  params.set("payment_intent_data[metadata][payment_method]", input.paymentMethod);

  const response = await fetchImpl(`${config.apiBaseUrl}/v1/checkout/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Idempotency-Key": input.idempotencyKey,
      Accept: "application/json",
    },
    body: params.toString(),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(`stripe_checkout_session_failed:${response.status}`);
  }

  const body: unknown = await response.json().catch(() => null);
  if (!isRecord(body)) {
    throw new Error("stripe_checkout_session_invalid_response");
  }

  const sessionId = asString(body.id);
  const checkoutUrl = asString(body.url);
  if (!sessionId || !checkoutUrl || !isValidHttpsUrl(checkoutUrl)) {
    throw new Error("stripe_checkout_session_missing_fields");
  }

  const expiresAt =
    typeof body.expires_at === "number" && Number.isFinite(body.expires_at)
      ? new Date(body.expires_at * 1000).toISOString()
      : null;

  return {
    provider: "stripe",
    externalRef: sessionId,
    checkoutUrl,
    paymentMethod: input.paymentMethod,
    amountSatang: input.amountSatang,
    currency: "THB",
    expiresAt,
    status: "pending",
  };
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
 * Verifies Stripe `Stripe-Signature` header (`t=...,v1=...`) with replay window <= 300s
 * and HMAC-SHA256 over `${t}.${rawBody}` using `crypto.timingSafeEqual`.
 */
export function verifyStripeWebhookSignature(input: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  webhookSecret: string;
  nowSeconds?: number;
  maxAgeSeconds?: number;
}):
  | { valid: true; timestamp: number }
  | { valid: false; reason: string } {
  const secret = input.webhookSecret.trim();
  const header = input.signatureHeader?.trim();

  if (!secret || !header) {
    return { valid: false, reason: "missing_signature_header" };
  }

  let timestampRaw: string | null = null;
  const v1Signatures: string[] = [];

  for (const part of header.split(",")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!val) continue;
    if (key === "t" && timestampRaw === null) {
      timestampRaw = val;
    } else if (key === "v1") {
      v1Signatures.push(val);
    }
  }

  if (!timestampRaw || v1Signatures.length === 0) {
    return { valid: false, reason: "malformed_signature_header" };
  }

  if (!/^\d+$/.test(timestampRaw)) {
    return { valid: false, reason: "invalid_timestamp" };
  }

  const timestamp = Number(timestampRaw);
  const nowSeconds = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxAgeSeconds = input.maxAgeSeconds ?? STRIPE_WEBHOOK_MAX_AGE_SECONDS;
  if (
    !Number.isSafeInteger(timestamp) ||
    Math.abs(nowSeconds - timestamp) > maxAgeSeconds
  ) {
    return { valid: false, reason: "timestamp_out_of_range" };
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestampRaw}.${input.rawBody}`, "utf8")
    .digest("hex");

  const matched = v1Signatures.some((sig) => timingSafeHexEqual(sig, expected));
  if (!matched) {
    return { valid: false, reason: "invalid_signature" };
  }

  return { valid: true, timestamp };
}

/**
 * Extracts normalized payment details from Stripe webhook events
 * (`checkout.session.completed`, `checkout.session.async_payment_succeeded`, `payment_intent.succeeded`).
 */
export function parseStripeWebhookEvent(
  payload: unknown,
): ParsedStripeWebhookEvent | null {
  if (!isRecord(payload)) return null;

  const eventId = asString(payload.id);
  const eventType = asString(payload.type);
  const data = isRecord(payload.data) ? payload.data : null;
  const obj = data && isRecord(data.object) ? data.object : null;

  if (!eventId || !eventType || !obj) {
    return null;
  }

  const metadata = isRecord(obj.metadata) ? obj.metadata : {};
  const projectId =
    asString(metadata.project_id) ?? asString(obj.client_reference_id);
  const userId = asString(metadata.user_id);
  const idempotencyKey = asString(metadata.idempotency_key);
  const currency = asString(obj.currency)?.toLowerCase() ?? null;

  if (
    eventType === "checkout.session.completed" ||
    eventType === "checkout.session.async_payment_succeeded"
  ) {
    const paymentStatus = asString(obj.payment_status)?.toLowerCase();
    return {
      eventId,
      eventType,
      paid: paymentStatus === "paid",
      externalRef: asString(obj.id),
      paymentIntentId: asString(obj.payment_intent),
      amountSatang: asPositiveInt(obj.amount_total),
      currency,
      projectId,
      userId,
      idempotencyKey,
    };
  }

  if (eventType === "payment_intent.succeeded") {
    const status = asString(obj.status)?.toLowerCase();
    const paymentStatus = asString(obj.payment_status)?.toLowerCase();
    const paid = status === "succeeded" || paymentStatus === "paid";
    return {
      eventId,
      eventType,
      paid,
      externalRef: asString(obj.id),
      paymentIntentId: asString(obj.id),
      amountSatang:
        asPositiveInt(obj.amount_received) ??
        asPositiveInt(obj.amount_total) ??
        asPositiveInt(obj.amount),
      currency,
      projectId,
      userId,
      idempotencyKey,
    };
  }

  return {
    eventId,
    eventType,
    paid: false,
    externalRef: asString(obj.id),
    paymentIntentId: null,
    amountSatang: null,
    currency,
    projectId,
    userId,
    idempotencyKey,
  };
}
