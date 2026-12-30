import crypto from "node:crypto";
import { DEFAULT_SYSTEM_CONFIGS } from "@/modules/config/pricing";

export interface PkceChallenge {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  state: string;
  nonce: string;
}

/**
 * Generates cryptographically strong PKCE S256 parameters, state, and nonce
 * for OIDC Authorization Code flow (ThaID RP).
 */
export function createPkceChallenge(): PkceChallenge {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  const state = crypto.randomBytes(24).toString("base64url");
  const nonce = crypto.randomBytes(24).toString("base64url");

  return {
    codeVerifier,
    codeChallenge,
    codeChallengeMethod: "S256",
    state,
    nonce,
  };
}

export interface RawVerifiedIdentityClaims {
  /** Provider subject identifier (e.g. OIDC `sub`). Never stored raw. */
  providerSubject: string;
  /** Raw 13-digit national ID or canonical person identifier. Used ONLY in memory to compute salted HMAC hash, then discarded. */
  nationalId?: string;
  /** ISO date string (YYYY-MM-DD) used ONLY in memory to evaluate age 20 and older eligibility and extract birthYear. */
  birthdate?: string;
}

export interface MinimizedIdentityRecord {
  providerReferenceHash: string;
  duplicateSignalHash: string;
  isAge20Plus: boolean;
  birthYear: number | null;
}

function hmacSha256Hex(pepper: string, value: string): string {
  return crypto.createHmac("sha256", pepper).update(value, "utf8").digest("hex");
}

function evaluateAge20Plus(
  birthdate: string | undefined,
  now: Date = new Date(),
): { isAge20Plus: boolean; birthYear: number | null } {
  if (!birthdate || !/^\d{4}-\d{2}-\d{2}$/.test(birthdate)) {
    return { isAge20Plus: false, birthYear: null };
  }
  const [yStr, mStr, dStr] = birthdate.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) {
    return { isAge20Plus: false, birthYear: null };
  }

  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;
  const currentDay = now.getUTCDate();
  const age =
    currentYear -
    year -
    (currentMonth < month || (currentMonth === month && currentDay < day) ? 1 : 0);

  return {
    isAge20Plus: age >= DEFAULT_SYSTEM_CONFIGS.minimum_respondent_age,
    birthYear: year,
  };
}

/**
 * PDPA Data Minimization transform:
 * Converts raw verified identity claims into ONLY the non-reversible salted hashes
 * and age 20 and older eligibility flag (Thai legal age of majority) required by `identity_vault.user_identities`.
 * Never returns raw national ID, full birthdate, address, laser code, or ID card images.
 */
export function minimizeVerifiedIdentityClaims(
  claims: RawVerifiedIdentityClaims,
  pepper: string,
  now: Date = new Date(),
): MinimizedIdentityRecord {
  const cleanPepper = pepper.trim();
  if (cleanPepper.length < 16) {
    throw new Error("IDENTITY_HASH_PEPPER must be at least 16 characters");
  }
  const cleanSub = claims.providerSubject.trim();
  if (!cleanSub) {
    throw new Error("providerSubject is required");
  }

  const normalizedPid = (claims.nationalId ?? "").replace(/\D/g, "");
  const dedupInput = normalizedPid.length === 13 ? `pid:${normalizedPid}` : `sub:${cleanSub}`;
  const { isAge20Plus, birthYear } = evaluateAge20Plus(claims.birthdate, now);

  return {
    providerReferenceHash: hmacSha256Hex(cleanPepper, `ref:${cleanSub}`),
    duplicateSignalHash: hmacSha256Hex(cleanPepper, dedupInput),
    isAge20Plus,
    birthYear,
  };
}
