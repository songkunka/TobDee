export type IdentityVerificationMode =
  | "disabled"
  | "didit"
  | "iapp"
  | "thaid_rp"
  | "ekyc_vendor";

export type IdentityFlowType = "none" | "hosted" | "embedded";

export type IdentityReadinessReasonCode =
  | null
  | "identity_verification_disabled"
  | "didit_credentials_missing"
  | "iapp_credentials_missing"
  | "thaid_rp_not_authorized"
  | "thaid_credentials_missing"
  | "ekyc_vendor_not_authorized"
  | "ekyc_credentials_missing";

type EnvSource = Readonly<Record<string, string | undefined>>;

export interface IdentityVerificationReadiness {
  enabled: boolean;
  mode: IdentityVerificationMode;
  /** True ONLY when DOPA ThaID RP authorization and credentials are explicitly present. */
  isThaiDConnected: boolean;
  providerLabel: string | null;
  /** Indicates whether the UI launches a hosted redirect or renders an embedded capture wizard. */
  flowType: IdentityFlowType;
  reasonCode: IdentityReadinessReasonCode;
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

function hasValidPepper(raw: string | undefined): boolean {
  const value = clean(raw);
  return Boolean(value && value.length >= 16);
}

export function parseIdentityVerificationMode(
  raw: string | undefined,
): IdentityVerificationMode {
  if (
    raw === "didit" ||
    raw === "iapp" ||
    raw === "thaid_rp" ||
    raw === "ekyc_vendor" ||
    raw === "disabled"
  ) {
    return raw;
  }
  return "disabled";
}

/**
 * Evaluates whether live identity verification may be started.
 * - Defaults strictly to `disabled` until a live provider and credentials are explicitly configured.
 * - Supports `didit` (Primary hosted KYC v3), `iapp` (Secondary embedded Thai ID OCR + Liveness + Face Match v3),
 *   `thaid_rp` (Long-term DOPA ThaID RP OIDC+PKCE), and legacy `ekyc_vendor`.
 * - Never treats non-ThaID providers as DOPA ThaID connectivity and never enables fake sessions.
 */
export function evaluateIdentityVerificationReadiness(
  source: EnvSource = process.env,
): IdentityVerificationReadiness {
  const mode = parseIdentityVerificationMode(clean(source.IDENTITY_VERIFICATION_MODE));

  if (mode === "disabled") {
    return {
      enabled: false,
      mode: "disabled",
      isThaiDConnected: false,
      providerLabel: null,
      flowType: "none",
      reasonCode: "identity_verification_disabled",
      missingRequirements: [
        "configure_identity_verification_mode_didit_iapp_or_thaid_rp",
        "configure_verified_provider_credentials_and_hash_pepper",
      ],
    };
  }

  if (mode === "didit") {
    const missing: string[] = [];
    if (!clean(source.DIDIT_API_KEY)) missing.push("DIDIT_API_KEY");
    if (!clean(source.DIDIT_WORKFLOW_ID)) missing.push("DIDIT_WORKFLOW_ID");
    if (!clean(source.DIDIT_WEBHOOK_SECRET)) missing.push("DIDIT_WEBHOOK_SECRET");
    const customBase = clean(source.DIDIT_API_BASE_URL);
    if (customBase && !isValidHttpsUrl(customBase)) {
      missing.push("DIDIT_API_BASE_URL");
    }
    if (!hasValidPepper(source.IDENTITY_HASH_PEPPER)) {
      missing.push("IDENTITY_HASH_PEPPER");
    }

    if (missing.length > 0) {
      return {
        enabled: false,
        mode: "didit",
        isThaiDConnected: false,
        providerLabel: "Didit eKYC",
        flowType: "hosted",
        reasonCode: "didit_credentials_missing",
        missingRequirements: missing,
      };
    }

    return {
      enabled: true,
      mode: "didit",
      isThaiDConnected: false,
      providerLabel: "Didit eKYC",
      flowType: "hosted",
      reasonCode: null,
      missingRequirements: [],
    };
  }

  if (mode === "iapp") {
    const missing: string[] = [];
    if (!clean(source.IAPP_API_KEY)) missing.push("IAPP_API_KEY");
    const customBase = clean(source.IAPP_API_BASE_URL);
    if (customBase && !isValidHttpsUrl(customBase)) {
      missing.push("IAPP_API_BASE_URL");
    }
    if (!hasValidPepper(source.IDENTITY_HASH_PEPPER)) {
      missing.push("IDENTITY_HASH_PEPPER");
    }

    if (missing.length > 0) {
      return {
        enabled: false,
        mode: "iapp",
        isThaiDConnected: false,
        providerLabel: "iApp eKYC",
        flowType: "embedded",
        reasonCode: "iapp_credentials_missing",
        missingRequirements: missing,
      };
    }

    return {
      enabled: true,
      mode: "iapp",
      isThaiDConnected: false,
      providerLabel: "iApp eKYC",
      flowType: "embedded",
      reasonCode: null,
      missingRequirements: [],
    };
  }

  if (mode === "thaid_rp") {
    const missing: string[] = [];
    const approved = clean(source.THAID_RP_APPROVED) === "true";
    if (!approved) missing.push("dopa_thaid_rp_authorization_approval");
    if (!clean(source.THAID_CLIENT_ID)) missing.push("THAID_CLIENT_ID");
    if (!clean(source.THAID_CLIENT_SECRET)) missing.push("THAID_CLIENT_SECRET");
    if (!isValidHttpsUrl(clean(source.THAID_ISSUER_URL))) missing.push("THAID_ISSUER_URL");
    if (!isValidHttpsUrl(clean(source.THAID_REDIRECT_URI))) missing.push("THAID_REDIRECT_URI");
    if (!clean(source.THAID_SCOPES)) missing.push("THAID_SCOPES");
    if (!hasValidPepper(source.IDENTITY_HASH_PEPPER)) missing.push("IDENTITY_HASH_PEPPER");

    if (missing.length > 0) {
      return {
        enabled: false,
        mode: "thaid_rp",
        isThaiDConnected: false,
        providerLabel: "ThaID (RP)",
        flowType: "hosted",
        reasonCode: approved ? "thaid_credentials_missing" : "thaid_rp_not_authorized",
        missingRequirements: missing,
      };
    }

    return {
      enabled: true,
      mode: "thaid_rp",
      isThaiDConnected: true,
      providerLabel: "ThaID (RP)",
      flowType: "hosted",
      reasonCode: null,
      missingRequirements: [],
    };
  }

  // Separate legacy eKYC vendor track: never treated as automatic ThaID connectivity.
  const missing: string[] = [];
  const vendorApproved = clean(source.EKYC_VENDOR_APPROVED) === "true";
  const vendorName = clean(source.EKYC_VENDOR_NAME);
  if (!vendorApproved) missing.push("ekyc_vendor_contract_and_pricing_approval");
  if (!vendorName) missing.push("EKYC_VENDOR_NAME");
  if (!isValidHttpsUrl(clean(source.EKYC_API_BASE_URL))) missing.push("EKYC_API_BASE_URL");
  if (!clean(source.EKYC_API_KEY)) missing.push("EKYC_API_KEY");
  if (!hasValidPepper(source.IDENTITY_HASH_PEPPER)) missing.push("IDENTITY_HASH_PEPPER");

  if (missing.length > 0) {
    return {
      enabled: false,
      mode: "ekyc_vendor",
      isThaiDConnected: false,
      providerLabel: vendorName ?? "eKYC",
      flowType: "hosted",
      reasonCode: vendorApproved ? "ekyc_credentials_missing" : "ekyc_vendor_not_authorized",
      missingRequirements: missing,
    };
  }

  return {
    enabled: true,
    mode: "ekyc_vendor",
    isThaiDConnected: false,
    providerLabel: vendorName ?? "eKYC",
    flowType: "hosted",
    reasonCode: null,
    missingRequirements: [],
  };
}
