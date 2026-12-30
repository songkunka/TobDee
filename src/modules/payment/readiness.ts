export type PaymentGatewayMode = "disabled" | "stripe" | "omise";

export type PaymentMethodType = "promptpay" | "card";

export type PaymentReadinessReasonCode =
  | null
  | "payment_gateway_disabled"
  | "stripe_credentials_missing"
  | "omise_credentials_missing";

type EnvSource = Readonly<Record<string, string | undefined>>;

export interface PaymentGatewayReadiness {
  enabled: boolean;
  mode: PaymentGatewayMode;
  providerLabel: string | null;
  supportedMethods: PaymentMethodType[];
  reasonCode: PaymentReadinessReasonCode;
  missingRequirements: string[];
}

function clean(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

function isValidHttpsUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" && !parsed.hostname.endsWith(".invalid");
  } catch {
    return false;
  }
}

export function parsePaymentGatewayMode(
  raw: string | undefined,
): PaymentGatewayMode {
  if (raw === "stripe" || raw === "omise" || raw === "disabled") {
    return raw;
  }
  return "disabled";
}

/**
 * Evaluates whether a live Thailand payment gateway is configured and ready.
 * - Defaults strictly to `disabled` (fail-closed) until real provider credentials exist.
 * - Never fabricates live payment approvals when credentials are missing.
 */
export function evaluatePaymentGatewayReadiness(
  source: EnvSource = process.env,
): PaymentGatewayReadiness {
  const mode = parsePaymentGatewayMode(clean(source.PAYMENT_GATEWAY_MODE));

  if (mode === "disabled") {
    return {
      enabled: false,
      mode: "disabled",
      providerLabel: null,
      supportedMethods: [],
      reasonCode: "payment_gateway_disabled",
      missingRequirements: [
        "configure_payment_gateway_mode_stripe_or_omise",
      ],
    };
  }

  if (mode === "stripe") {
    const missing: string[] = [];
    if (!clean(source.STRIPE_SECRET_KEY)) missing.push("STRIPE_SECRET_KEY");
    if (!clean(source.STRIPE_WEBHOOK_SECRET)) {
      missing.push("STRIPE_WEBHOOK_SECRET");
    }
    const customBase = clean(source.STRIPE_API_BASE_URL);
    if (customBase && !isValidHttpsUrl(customBase)) {
      missing.push("STRIPE_API_BASE_URL");
    }

    if (missing.length > 0) {
      return {
        enabled: false,
        mode: "stripe",
        providerLabel: "Stripe Thailand",
        supportedMethods: ["promptpay", "card"],
        reasonCode: "stripe_credentials_missing",
        missingRequirements: missing,
      };
    }

    return {
      enabled: true,
      mode: "stripe",
      providerLabel: "Stripe Thailand",
      supportedMethods: ["promptpay", "card"],
      reasonCode: null,
      missingRequirements: [],
    };
  }

  // mode === "omise"
  const missing: string[] = [];
  if (!clean(source.OMISE_SECRET_KEY)) missing.push("OMISE_SECRET_KEY");
  const customBase = clean(source.OMISE_API_BASE_URL);
  if (customBase && !isValidHttpsUrl(customBase)) {
    missing.push("OMISE_API_BASE_URL");
  }

  if (missing.length > 0) {
    return {
      enabled: false,
      mode: "omise",
      providerLabel: "Omise / Opn Thailand",
      supportedMethods: ["promptpay", "card"],
      reasonCode: "omise_credentials_missing",
      missingRequirements: missing,
    };
  }

  return {
    enabled: true,
    mode: "omise",
    providerLabel: "Omise / Opn Thailand",
    supportedMethods: ["promptpay", "card"],
    reasonCode: null,
    missingRequirements: [],
  };
}
