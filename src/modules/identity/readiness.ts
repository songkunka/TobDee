export type IdentityVerificationMode = "disabled" | "thaid_rp" | "ekyc_vendor";

type EnvSource = Readonly<Record<string, string | undefined>>;

export interface IdentityVerificationReadiness {
  enabled: boolean;
  mode: IdentityVerificationMode;
  /** True ONLY when DOPA ThaID RP authorization and credentials are explicitly present. */
  isThaiDConnected: boolean;
  providerLabel: string | null;
  reasonCode:
    | null
    | "identity_verification_disabled"
    | "thaid_rp_not_authorized"
    | "thaid_credentials_missing"
    | "ekyc_vendor_not_authorized"
    | "ekyc_credentials_missing";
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

export function parseIdentityVerificationMode(
  raw: string | undefined,
): IdentityVerificationMode {
  if (raw === "thaid_rp" || raw === "ekyc_vendor" || raw === "disabled") {
    return raw;
  }
  return "disabled";
}

/**
 * Evaluates whether live identity verification may be started.
 * - Defaults strictly to `disabled` until RP / vendor authorization, pricing, and credentials are confirmed.
 * - Treats `ekyc_vendor` as a completely separate track from `thaid_rp` (never assumes ThaID access).
 * - Never enables mock sessions as real verification.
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
      reasonCode: "identity_verification_disabled",
      missingRequirements: [
        "confirm_identity_verification_track_thaid_rp_or_ekyc_vendor",
        "obtain_rp_authorization_or_vendor_contract_and_pricing",
        "configure_verified_provider_credentials_and_hash_pepper",
      ],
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
    if (!clean(source.IDENTITY_HASH_PEPPER)) missing.push("IDENTITY_HASH_PEPPER");

    if (missing.length > 0) {
      return {
        enabled: false,
        mode: "thaid_rp",
        isThaiDConnected: false,
        providerLabel: "ThaID (RP)",
        reasonCode: approved ? "thaid_credentials_missing" : "thaid_rp_not_authorized",
        missingRequirements: missing,
      };
    }

    return {
      enabled: true,
      mode: "thaid_rp",
      isThaiDConnected: true,
      providerLabel: "ThaID (RP)",
      reasonCode: null,
      missingRequirements: [],
    };
  }

  // Separate eKYC vendor track: never treated as automatic ThaID connectivity.
  const missing: string[] = [];
  const vendorApproved = clean(source.EKYC_VENDOR_APPROVED) === "true";
  const vendorName = clean(source.EKYC_VENDOR_NAME);
  if (!vendorApproved) missing.push("ekyc_vendor_contract_and_pricing_approval");
  if (!vendorName) missing.push("EKYC_VENDOR_NAME");
  if (!isValidHttpsUrl(clean(source.EKYC_API_BASE_URL))) missing.push("EKYC_API_BASE_URL");
  if (!clean(source.EKYC_API_KEY)) missing.push("EKYC_API_KEY");
  if (!clean(source.IDENTITY_HASH_PEPPER)) missing.push("IDENTITY_HASH_PEPPER");

  if (missing.length > 0) {
    return {
      enabled: false,
      mode: "ekyc_vendor",
      isThaiDConnected: false,
      providerLabel: vendorName ?? "eKYC",
      reasonCode: vendorApproved ? "ekyc_credentials_missing" : "ekyc_vendor_not_authorized",
      missingRequirements: missing,
    };
  }

  return {
    enabled: true,
    mode: "ekyc_vendor",
    isThaiDConnected: false,
    providerLabel: vendorName ?? "eKYC",
    reasonCode: null,
    missingRequirements: [],
  };
}
