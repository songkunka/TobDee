import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getAdminMock } = vi.hoisted(() => ({
  getAdminMock: vi.fn(),
}));

vi.mock("@/lib/supabase/v1", () => ({
  createSupabaseAdminClient: () => getAdminMock(),
}));

import { POST as omiseWebhookPost } from "@/app/api/v1/payment/webhooks/omise/route";
import { POST as stripeWebhookPost } from "@/app/api/v1/payment/webhooks/stripe/route";
import { validateApiMutationCsrf } from "@/lib/security/hardening";
import {
  createOmiseTopupCharge,
  isOmiseChargeSettledThb,
  readOmiseConfig,
  verifyOmiseWebhookAndFetchCharge,
} from "@/modules/payment/omise";
import { evaluatePaymentGatewayReadiness } from "@/modules/payment/readiness";
import {
  createStripeTopupSession,
  parseStripeWebhookEvent,
  readStripeConfig,
  verifyStripeWebhookSignature,
} from "@/modules/payment/stripe";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";
const STRIPE_WEBHOOK_SECRET = "whsec_test_tobdee_stripe_secret_98765";
const OMISE_WEBHOOK_SECRET = "omise_wh_secret_tobdee_54321";

const FULL_STRIPE_ENV = {
  PAYMENT_GATEWAY_MODE: "stripe",
  STRIPE_SECRET_KEY: "sk_test_tobdee_secret_key",
  STRIPE_WEBHOOK_SECRET,
} as const;

const FULL_OMISE_ENV = {
  PAYMENT_GATEWAY_MODE: "omise",
  OMISE_SECRET_KEY: "skey_test_tobdee_secret_key",
  OMISE_PUBLIC_KEY: "pkey_test_tobdee_public_key",
  OMISE_WEBHOOK_SECRET,
} as const;

interface PaymentTxRow {
  id: string;
  provider: string;
  external_ref: string;
  idempotency_key: string;
  amount_satang: number;
  currency: string;
  status: string;
  mode: string;
}

interface PostedLedgerRpcCall {
  p_idempotency_key: string;
  p_tx_type: string;
  p_reference_type: string;
  p_reference_id: string;
  p_mode: string;
  p_created_by: string | null;
  p_metadata_json: Record<string, unknown>;
  p_entries: Array<{
    account_type: string;
    owner_type: string;
    owner_id: string;
    direction: "DEBIT" | "CREDIT";
    amount_satang: number;
  }>;
}

function createInMemoryPaymentAdmin(initialRows: PaymentTxRow[] = []) {
  const paymentRows: PaymentTxRow[] = initialRows.map((r) => ({ ...r }));
  const ledgerByKey = new Map<string, string>();
  const ledgerCalls: PostedLedgerRpcCall[] = [];
  const auditLogs: Record<string, unknown>[] = [];
  let rowSeq = 1;
  let txSeq = 1;

  const from = (table: string) => {
    if (table === "payment_transactions") {
      return {
        select: () => {
          const filters: Array<(r: PaymentTxRow) => boolean> = [];
          const chain = {
            eq: (col: string, val: unknown) => {
              filters.push(
                (r) => (r as unknown as Record<string, unknown>)[col] === val,
              );
              return chain;
            },
            maybeSingle: async () => {
              const found = paymentRows.find((r) =>
                filters.every((fn) => fn(r)),
              );
              return { data: found ?? null, error: null };
            },
          };
          return chain;
        },
        insert: async (row: Omit<PaymentTxRow, "id">) => {
          const duplicate = paymentRows.find(
            (r) => r.idempotency_key === row.idempotency_key,
          );
          if (duplicate) {
            return { data: null, error: { code: "23505", message: "duplicate" } };
          }
          paymentRows.push({ ...row, id: `pay-${rowSeq++}` });
          return { data: null, error: null };
        },
        update: (patch: Partial<PaymentTxRow>) => {
          const filters: Array<(r: PaymentTxRow) => boolean> = [];
          const apply = () => {
            for (let i = 0; i < paymentRows.length; i += 1) {
              if (filters.every((fn) => fn(paymentRows[i]))) {
                paymentRows[i] = { ...paymentRows[i], ...patch };
              }
            }
            return { data: null, error: null };
          };
          const chain: {
            eq: (col: string, val: unknown) => typeof chain;
            then: Promise<{ data: null; error: null }>["then"];
          } = {
            eq: (col: string, val: unknown) => {
              filters.push(
                (r) => (r as unknown as Record<string, unknown>)[col] === val,
              );
              return chain;
            },
            then: (onFulfilled, onRejected) =>
              Promise.resolve(apply()).then(onFulfilled, onRejected),
          };
          return chain;
        },
      };
    }

    if (table === "audit_logs") {
      return {
        insert: async (entry: Record<string, unknown>) => {
          auditLogs.push(entry);
          return { data: null, error: null };
        },
      };
    }

    throw new Error(`Unexpected table in payment test mock: ${table}`);
  };

  const rpc = async (name: string, params: PostedLedgerRpcCall) => {
    if (name !== "post_double_entry_tx") {
      throw new Error(`Unexpected RPC in payment test mock: ${name}`);
    }
    ledgerCalls.push(params);
    const existing = ledgerByKey.get(params.p_idempotency_key);
    if (existing) {
      return { data: existing, error: null };
    }
    const id = `ltx-${txSeq++}`;
    ledgerByKey.set(params.p_idempotency_key, id);
    return { data: id, error: null };
  };

  return {
    admin: { from, rpc },
    paymentRows,
    ledgerByKey,
    ledgerCalls,
    auditLogs,
  };
}

function buildStripeSignature(
  rawBody: string,
  timestamp: number,
  secret = STRIPE_WEBHOOK_SECRET,
): string {
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
  return `t=${timestamp},v1=${sig}`;
}

describe("Multi-Provider Payment Gateways (Stripe TH & Omise/Opn TH)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe("evaluatePaymentGatewayReadiness()", () => {
    it("defaults to fail-closed disabled mode when unset or disabled", () => {
      const unset = evaluatePaymentGatewayReadiness({});
      expect(unset.enabled).toBe(false);
      expect(unset.mode).toBe("disabled");
      expect(unset.providerLabel).toBeNull();
      expect(unset.supportedMethods).toEqual([]);
      expect(unset.reasonCode).toBe("payment_gateway_disabled");

      const explicit = evaluatePaymentGatewayReadiness({
        PAYMENT_GATEWAY_MODE: "disabled",
      });
      expect(explicit.enabled).toBe(false);
      expect(explicit.mode).toBe("disabled");
    });

    it("evaluates stripe readiness accurately for missing vs valid credentials", () => {
      const missing = evaluatePaymentGatewayReadiness({
        PAYMENT_GATEWAY_MODE: "stripe",
      });
      expect(missing.enabled).toBe(false);
      expect(missing.mode).toBe("stripe");
      expect(missing.reasonCode).toBe("stripe_credentials_missing");
      expect(missing.missingRequirements).toEqual(
        expect.arrayContaining(["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]),
      );
      expect(readStripeConfig({ PAYMENT_GATEWAY_MODE: "stripe" })).toBeNull();

      const badBase = evaluatePaymentGatewayReadiness({
        ...FULL_STRIPE_ENV,
        STRIPE_API_BASE_URL: "http://insecure.example.com",
      });
      expect(badBase.enabled).toBe(false);
      expect(badBase.missingRequirements).toContain("STRIPE_API_BASE_URL");

      const ready = evaluatePaymentGatewayReadiness(FULL_STRIPE_ENV);
      expect(ready).toEqual({
        enabled: true,
        mode: "stripe",
        providerLabel: "Stripe Thailand",
        supportedMethods: ["promptpay", "card"],
        reasonCode: null,
        missingRequirements: [],
      });
    });

    it("evaluates omise readiness accurately for missing vs valid credentials", () => {
      const missing = evaluatePaymentGatewayReadiness({
        PAYMENT_GATEWAY_MODE: "omise",
      });
      expect(missing.enabled).toBe(false);
      expect(missing.mode).toBe("omise");
      expect(missing.reasonCode).toBe("omise_credentials_missing");
      expect(missing.missingRequirements).toContain("OMISE_SECRET_KEY");
      expect(readOmiseConfig({ PAYMENT_GATEWAY_MODE: "omise" })).toBeNull();

      const badBase = evaluatePaymentGatewayReadiness({
        ...FULL_OMISE_ENV,
        OMISE_API_BASE_URL: "http://insecure.example.com",
      });
      expect(badBase.enabled).toBe(false);
      expect(badBase.missingRequirements).toContain("OMISE_API_BASE_URL");

      const ready = evaluatePaymentGatewayReadiness(FULL_OMISE_ENV);
      expect(ready).toEqual({
        enabled: true,
        mode: "omise",
        providerLabel: "Omise / Opn Thailand",
        supportedMethods: ["promptpay", "card"],
        reasonCode: null,
        missingRequirements: [],
      });
    });
  });

  describe("Stripe signature verification & Checkout Session creation", () => {
    it("verifies valid Stripe-Signature and rejects tampered, stale (>300s), and missing headers", () => {
      const now = 1_750_000_000;
      const rawBody = JSON.stringify({
        id: "evt_123",
        type: "checkout.session.completed",
      });
      const validHeader = buildStripeSignature(rawBody, now - 45);

      expect(
        verifyStripeWebhookSignature({
          rawBody,
          signatureHeader: validHeader,
          webhookSecret: STRIPE_WEBHOOK_SECRET,
          nowSeconds: now,
        }),
      ).toEqual({ valid: true, timestamp: now - 45 });

      // Tampered payload
      expect(
        verifyStripeWebhookSignature({
          rawBody: `${rawBody} `,
          signatureHeader: validHeader,
          webhookSecret: STRIPE_WEBHOOK_SECRET,
          nowSeconds: now,
        }),
      ).toEqual({ valid: false, reason: "invalid_signature" });

      // Stale timestamp (> 300s)
      const staleHeader = buildStripeSignature(rawBody, now - 301);
      expect(
        verifyStripeWebhookSignature({
          rawBody,
          signatureHeader: staleHeader,
          webhookSecret: STRIPE_WEBHOOK_SECRET,
          nowSeconds: now,
        }),
      ).toEqual({ valid: false, reason: "timestamp_out_of_range" });

      // Future timestamp (> 300s)
      const futureHeader = buildStripeSignature(rawBody, now + 301);
      expect(
        verifyStripeWebhookSignature({
          rawBody,
          signatureHeader: futureHeader,
          webhookSecret: STRIPE_WEBHOOK_SECRET,
          nowSeconds: now,
        }),
      ).toEqual({ valid: false, reason: "timestamp_out_of_range" });

      // Missing header
      expect(
        verifyStripeWebhookSignature({
          rawBody,
          signatureHeader: null,
          webhookSecret: STRIPE_WEBHOOK_SECRET,
          nowSeconds: now,
        }),
      ).toEqual({ valid: false, reason: "missing_signature_header" });

      // Malformed header
      expect(
        verifyStripeWebhookSignature({
          rawBody,
          signatureHeader: "v1=deadbeef",
          webhookSecret: STRIPE_WEBHOOK_SECRET,
          nowSeconds: now,
        }),
      ).toEqual({ valid: false, reason: "malformed_signature_header" });
    });

    it("creates Stripe Checkout Sessions for promptpay and card with thb currency, Idempotency-Key, and metadata", async () => {
      const config = readStripeConfig(FULL_STRIPE_ENV)!;

      for (const method of ["promptpay", "card"] as const) {
        const fetchMock = vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              id: `cs_test_${method}_001`,
              url: `https://checkout.stripe.com/c/pay/cs_test_${method}_001`,
              expires_at: 1_760_000_000,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );

        const result = await createStripeTopupSession(
          config,
          {
            projectId: PROJECT_ID,
            userId: USER_ID,
            amountSatang: 150_000,
            paymentMethod: method,
            idempotencyKey: `${PROJECT_ID}:topup-${method}-1`,
            successUrl: `https://tobdee.example.com/my-surveys/${PROJECT_ID}/settings?topup=success`,
            cancelUrl: `https://tobdee.example.com/my-surveys/${PROJECT_ID}/settings?topup=cancel`,
            projectTitle: "สำรวจพฤติกรรมผู้บริโภค",
          },
          fetchMock as unknown as typeof fetch,
        );

        expect(result).toMatchObject({
          provider: "stripe",
          externalRef: `cs_test_${method}_001`,
          checkoutUrl: `https://checkout.stripe.com/c/pay/cs_test_${method}_001`,
          paymentMethod: method,
          amountSatang: 150_000,
          currency: "THB",
          status: "pending",
        });

        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(url).toBe("https://api.stripe.com/v1/checkout/sessions");
        expect(init.method).toBe("POST");

        const headers = init.headers as Record<string, string>;
        expect(headers.Authorization).toBe(`Bearer ${config.secretKey}`);
        expect(headers["Idempotency-Key"]).toBe(
          `${PROJECT_ID}:topup-${method}-1`,
        );

        const bodyParams = new URLSearchParams(String(init.body));
        expect(bodyParams.get("mode")).toBe("payment");
        expect(bodyParams.get("currency")).toBe("thb");
        expect(bodyParams.get("payment_method_types[0]")).toBe(method);
        expect(bodyParams.get("line_items[0][price_data][currency]")).toBe("thb");
        expect(bodyParams.get("line_items[0][price_data][unit_amount]")).toBe(
          "150000",
        );
        expect(bodyParams.get("metadata[project_id]")).toBe(PROJECT_ID);
        expect(bodyParams.get("metadata[user_id]")).toBe(USER_ID);
        expect(bodyParams.get("metadata[idempotency_key]")).toBe(
          `${PROJECT_ID}:topup-${method}-1`,
        );
      }
    });

    it("parses paid checkout.session.completed webhook payloads cleanly", () => {
      const parsed = parseStripeWebhookEvent({
        id: "evt_paid_1",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_live_001",
            payment_status: "paid",
            payment_intent: "pi_live_001",
            amount_total: 250_000,
            currency: "thb",
            metadata: {
              project_id: PROJECT_ID,
              user_id: USER_ID,
              idempotency_key: `${PROJECT_ID}:k1`,
            },
          },
        },
      });
      expect(parsed).toEqual({
        eventId: "evt_paid_1",
        eventType: "checkout.session.completed",
        paid: true,
        externalRef: "cs_live_001",
        paymentIntentId: "pi_live_001",
        amountSatang: 250_000,
        currency: "thb",
        projectId: PROJECT_ID,
        userId: USER_ID,
        idempotencyKey: `${PROJECT_ID}:k1`,
      });
    });
  });

  describe("Omise / Opn Thailand PromptPay source+charge & authoritative reconciliation", () => {
    it("creates PromptPay source then charge returning scannable QR image URL and expiry", async () => {
      const config = readOmiseConfig(FULL_OMISE_ENV)!;
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id: "src_test_pp_001",
              type: "promptpay",
              expires_at: "2026-12-30T20:00:00Z",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id: "chrg_test_pp_001",
              status: "pending",
              paid: false,
              amount: 100_000,
              currency: "THB",
              expires_at: "2026-12-30T20:00:00Z",
              source: {
                id: "src_test_pp_001",
                scannable_code: {
                  image: {
                    download_uri: "https://api.omise.co/charges/chrg_test_pp_001/documents/doc_qr",
                  },
                },
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );

      const res = await createOmiseTopupCharge(
        config,
        {
          projectId: PROJECT_ID,
          userId: USER_ID,
          amountSatang: 100_000,
          paymentMethod: "promptpay",
          idempotencyKey: `${PROJECT_ID}:omise-pp-1`,
          returnUri: `https://tobdee.example.com/my-surveys/${PROJECT_ID}/settings`,
        },
        fetchMock as unknown as typeof fetch,
      );

      expect(res).toEqual({
        provider: "omise",
        externalRef: "chrg_test_pp_001",
        paymentMethod: "promptpay",
        amountSatang: 100_000,
        currency: "THB",
        status: "pending",
        qrImageUrl: "https://api.omise.co/charges/chrg_test_pp_001/documents/doc_qr",
        authorizeUri: null,
        expiresAt: "2026-12-30T20:00:00Z",
      });

      expect(fetchMock).toHaveBeenCalledTimes(2);
      const [srcUrl, srcInit] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(srcUrl).toBe("https://api.omise.co/sources");
      const srcBody = new URLSearchParams(String(srcInit.body));
      expect(srcBody.get("type")).toBe("promptpay");
      expect(srcBody.get("currency")).toBe("THB");
      expect(srcBody.get("amount")).toBe("100000");

      const [chgUrl, chgInit] = fetchMock.mock.calls[1] as [string, RequestInit];
      expect(chgUrl).toBe("https://api.omise.co/charges");
      const chgBody = new URLSearchParams(String(chgInit.body));
      expect(chgBody.get("source")).toBe("src_test_pp_001");
      expect(chgBody.get("metadata[project_id]")).toBe(PROJECT_ID);
    });

    it("authoritatively fetches GET /charges/{id} and only settles paid THB successful charges", async () => {
      const config = readOmiseConfig(FULL_OMISE_ENV)!;
      const webhookBody = JSON.stringify({
        key: "charge.complete",
        data: { id: "chrg_test_verify_001" },
      });

      // 1. Paid successful THB -> settled
      const paidFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            id: "chrg_test_verify_001",
            paid: true,
            status: "successful",
            amount: 200_000,
            currency: "THB",
            metadata: {
              project_id: PROJECT_ID,
              user_id: USER_ID,
              idempotency_key: `${PROJECT_ID}:omise-1`,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
      const paidResult = await verifyOmiseWebhookAndFetchCharge({
        config,
        rawBody: webhookBody,
        sharedSecretHeader: OMISE_WEBHOOK_SECRET,
        fetchImpl: paidFetch as unknown as typeof fetch,
      });
      expect(paidResult.valid).toBe(true);
      if (paidResult.valid && !paidResult.ignored) {
        expect(isOmiseChargeSettledThb(paidResult.charge)).toBe(true);
      }
      expect(paidFetch).toHaveBeenCalledWith(
        "https://api.omise.co/charges/chrg_test_verify_001",
        expect.objectContaining({ method: "GET" }),
      );

      // 2. Unpaid / pending -> NOT settled
      const pendingFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            id: "chrg_test_verify_001",
            paid: false,
            status: "pending",
            amount: 200_000,
            currency: "THB",
            metadata: { project_id: PROJECT_ID },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
      const pendingResult = await verifyOmiseWebhookAndFetchCharge({
        config,
        rawBody: webhookBody,
        sharedSecretHeader: OMISE_WEBHOOK_SECRET,
        fetchImpl: pendingFetch as unknown as typeof fetch,
      });
      expect(pendingResult.valid).toBe(true);
      if (pendingResult.valid && !pendingResult.ignored) {
        expect(isOmiseChargeSettledThb(pendingResult.charge)).toBe(false);
      }

      // 3. Wrong currency (USD) -> rejected
      expect(
        isOmiseChargeSettledThb({
          chargeId: "chrg_usd",
          paid: true,
          status: "successful",
          amountSatang: 200_000,
          currency: "USD",
          projectId: PROJECT_ID,
          userId: USER_ID,
          idempotencyKey: null,
        }),
      ).toBe(false);

      // 4. Wrong webhook secret -> 401 without calling Omise API
      const secretFailFetch = vi.fn();
      const badSecret = await verifyOmiseWebhookAndFetchCharge({
        config,
        rawBody: webhookBody,
        sharedSecretHeader: "wrong-secret",
        fetchImpl: secretFailFetch as unknown as typeof fetch,
      });
      expect(badSecret).toEqual({
        valid: false,
        status: 401,
        reason: "invalid_webhook_secret",
      });
      expect(secretFailFetch).not.toHaveBeenCalled();
    });
  });

  describe("Webhook Routes (Stripe & Omise) & CSRF Allowlist", () => {
    it("exempts Stripe and Omise signed webhook routes from browser Origin CSRF while requiring JSON", () => {
      for (const pathname of [
        "/api/v1/payment/webhooks/stripe",
        "/api/v1/payment/webhooks/omise",
      ]) {
        expect(
          validateApiMutationCsrf({
            method: "POST",
            pathname,
            origin: "https://external-provider.example",
            secFetchSite: "cross-site",
            contentType: "application/json",
            requestOrigin: "https://tobdee.com",
          }),
        ).toEqual({ ok: true });

        expect(
          validateApiMutationCsrf({
            method: "POST",
            pathname,
            contentType: "text/plain",
            requestOrigin: "https://tobdee.com",
          }),
        ).toEqual({ ok: false, reason: "csrf_unsupported_content_type" });
      }
    });

    it("POST /api/v1/payment/webhooks/stripe returns 503 when disabled, 401 on bad signature, and 200 idempotently on valid paid event", async () => {
      // 1. Disabled -> 503
      vi.stubEnv("PAYMENT_GATEWAY_MODE", "disabled");
      const disabledRes = await stripeWebhookPost(
        new Request("http://localhost:3000/api/v1/payment/webhooks/stripe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }),
      );
      expect(disabledRes.status).toBe(503);
      expect(disabledRes.headers.get("Cache-Control")).toBe("private, no-store");

      // 2. Enable Stripe
      for (const [k, v] of Object.entries(FULL_STRIPE_ENV)) {
        vi.stubEnv(k, v);
      }
      const { admin, paymentRows, ledgerCalls, ledgerByKey, auditLogs } =
        createInMemoryPaymentAdmin();
      getAdminMock.mockReturnValue(admin);

      const eventPayload = {
        id: "evt_stripe_paid_001",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_live_paid_001",
            payment_status: "paid",
            payment_intent: "pi_live_paid_001",
            amount_total: 120_000,
            currency: "thb",
            metadata: {
              project_id: PROJECT_ID,
              user_id: USER_ID,
              idempotency_key: `${PROJECT_ID}:stripe-topup-1`,
            },
          },
        },
      };
      const rawBody = JSON.stringify(eventPayload);
      const nowSec = Math.floor(Date.now() / 1000);

      // Bad signature -> 401
      const badSigRes = await stripeWebhookPost(
        new Request("http://localhost:3000/api/v1/payment/webhooks/stripe", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "stripe-signature": `t=${nowSec},v1=${"0".repeat(64)}`,
          },
          body: rawBody,
        }),
      );
      expect(badSigRes.status).toBe(401);

      // Valid paid event -> 200 & balanced PROJECT_TOPUP
      const validSig = buildStripeSignature(rawBody, nowSec);
      const okRes1 = await stripeWebhookPost(
        new Request("http://localhost:3000/api/v1/payment/webhooks/stripe", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "stripe-signature": validSig,
          },
          body: rawBody,
        }),
      );
      expect(okRes1.status).toBe(200);
      const okJson1 = await okRes1.json();
      expect(okJson1.ok).toBe(true);
      expect(okJson1.data).toMatchObject({
        received: true,
        processed: true,
        provider: "stripe",
        externalRef: "cs_live_paid_001",
        amountSatang: 120_000,
      });

      expect(paymentRows).toHaveLength(1);
      expect(paymentRows[0].status).toBe("succeeded");
      expect(ledgerCalls).toHaveLength(1);
      expect(ledgerCalls[0].p_tx_type).toBe("PROJECT_TOPUP");
      expect(ledgerCalls[0].p_idempotency_key).toBe(
        `topup:${PROJECT_ID}:stripe-topup-1`,
      );
      expect(ledgerCalls[0].p_entries).toEqual([
        {
          account_type: "external_clearing",
          owner_type: "external",
          owner_id: "stripe_thailand",
          direction: "DEBIT",
          amount_satang: 120_000,
        },
        {
          account_type: "project_available",
          owner_type: "project",
          owner_id: PROJECT_ID,
          direction: "CREDIT",
          amount_satang: 120_000,
        },
      ]);
      expect(auditLogs).toHaveLength(1);

      // Replay same webhook -> idempotent same ledgerTxId (single unique key)
      const okRes2 = await stripeWebhookPost(
        new Request("http://localhost:3000/api/v1/payment/webhooks/stripe", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "stripe-signature": validSig,
          },
          body: rawBody,
        }),
      );
      expect(okRes2.status).toBe(200);
      const okJson2 = await okRes2.json();
      expect(okJson2.data.transactionId).toBe(okJson1.data.transactionId);
      expect(ledgerByKey.size).toBe(1);
    });

    it("POST /api/v1/payment/webhooks/omise returns 503 when disabled, 401 on bad auth, ignores unpaid charges, and credits paid THB idempotently", async () => {
      // 1. Disabled -> 503
      vi.stubEnv("PAYMENT_GATEWAY_MODE", "disabled");
      const disabledRes = await omiseWebhookPost(
        new Request("http://localhost:3000/api/v1/payment/webhooks/omise", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }),
      );
      expect(disabledRes.status).toBe(503);
      expect(disabledRes.headers.get("Cache-Control")).toBe("private, no-store");

      // 2. Enable Omise
      for (const [k, v] of Object.entries(FULL_OMISE_ENV)) {
        vi.stubEnv(k, v);
      }
      const { admin, ledgerCalls, ledgerByKey } = createInMemoryPaymentAdmin();
      getAdminMock.mockReturnValue(admin);

      const webhookBody = JSON.stringify({
        key: "charge.complete",
        data: { id: "chrg_live_001" },
      });

      // Invalid secret -> 401
      const badAuthRes = await omiseWebhookPost(
        new Request("http://localhost:3000/api/v1/payment/webhooks/omise", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-omise-webhook-secret": "invalid",
          },
          body: webhookBody,
        }),
      );
      expect(badAuthRes.status).toBe(401);

      // Authoritative fetch returns unpaid/pending -> 200 processed=false, ZERO ledger credit
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              id: "chrg_live_001",
              paid: false,
              status: "pending",
              amount: 90_000,
              currency: "THB",
              metadata: {
                project_id: PROJECT_ID,
                user_id: USER_ID,
                idempotency_key: `${PROJECT_ID}:omise-1`,
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        ),
      );

      const unpaidRes = await omiseWebhookPost(
        new Request("http://localhost:3000/api/v1/payment/webhooks/omise", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-omise-webhook-secret": OMISE_WEBHOOK_SECRET,
          },
          body: webhookBody,
        }),
      );
      expect(unpaidRes.status).toBe(200);
      const unpaidJson = await unpaidRes.json();
      expect(unpaidJson.data).toMatchObject({
        received: true,
        processed: false,
        reason: "charge_not_settled",
      });
      expect(ledgerCalls).toHaveLength(0);

      // Authoritative fetch returns paid=true, status=successful, currency=THB -> 200 & balanced PROJECT_TOPUP
      vi.stubGlobal(
        "fetch",
        vi.fn().mockImplementation(
          async () =>
            new Response(
              JSON.stringify({
                id: "chrg_live_001",
                paid: true,
                status: "successful",
                amount: 90_000,
                currency: "THB",
                metadata: {
                  project_id: PROJECT_ID,
                  user_id: USER_ID,
                  idempotency_key: `${PROJECT_ID}:omise-1`,
                },
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            ),
        ),
      );

      const paidRes1 = await omiseWebhookPost(
        new Request("http://localhost:3000/api/v1/payment/webhooks/omise", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-omise-webhook-secret": OMISE_WEBHOOK_SECRET,
          },
          body: webhookBody,
        }),
      );
      expect(paidRes1.status).toBe(200);
      const paidJson1 = await paidRes1.json();
      expect(paidJson1.data).toMatchObject({
        received: true,
        processed: true,
        provider: "omise",
        externalRef: "chrg_live_001",
        amountSatang: 90_000,
      });

      expect(ledgerCalls).toHaveLength(1);
      expect(ledgerCalls[0].p_tx_type).toBe("PROJECT_TOPUP");
      expect(ledgerCalls[0].p_entries).toEqual([
        {
          account_type: "external_clearing",
          owner_type: "external",
          owner_id: "omise_thailand",
          direction: "DEBIT",
          amount_satang: 90_000,
        },
        {
          account_type: "project_available",
          owner_type: "project",
          owner_id: PROJECT_ID,
          direction: "CREDIT",
          amount_satang: 90_000,
        },
      ]);

      // Idempotent replay
      const paidRes2 = await omiseWebhookPost(
        new Request("http://localhost:3000/api/v1/payment/webhooks/omise", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-omise-webhook-secret": OMISE_WEBHOOK_SECRET,
          },
          body: webhookBody,
        }),
      );
      expect(paidRes2.status).toBe(200);
      const paidJson2 = await paidRes2.json();
      expect(paidJson2.data.transactionId).toBe(paidJson1.data.transactionId);
      expect(ledgerByKey.size).toBe(1);
    });
  });
});
