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
  /** Provider identifier (e.g. 'didit', 'iapp', 'thaid_rp') used to namespace providerReferenceHash. */
  provider?: string;
  /** Provider subject or session identifier (e.g. OIDC `sub` or Didit `session_id`). Never stored raw. */
  providerSubject: string;
  /** Raw 13-digit national ID or canonical person identifier. Used ONLY in memory to compute salted HMAC hash, then discarded. */
  nationalId?: string;
  /** Date of birth string (ISO YYYY-MM-DD, English, or Thai Buddhist Era) used ONLY in memory to evaluate minimum age 20 eligibility and extract birthYear. */
  birthdate?: string;
}

export interface MinimizedIdentityRecord {
  providerReferenceHash: string;
  duplicateSignalHash: string;
  isAge20Plus: boolean;
  birthYear: number | null;
}

const THAI_DIGITS_MAP: Readonly<Record<string, string>> = {
  "๐": "0",
  "๑": "1",
  "๒": "2",
  "๓": "3",
  "๔": "4",
  "๕": "5",
  "๖": "6",
  "๗": "7",
  "๘": "8",
  "๙": "9",
};

const THAI_MONTHS: Readonly<Record<string, number>> = {
  "ม.ค.": 1,
  "ม.ค": 1,
  มกราคม: 1,
  "ก.พ.": 2,
  "ก.พ": 2,
  กุมภาพันธ์: 2,
  "มี.ค.": 3,
  "มี.ค": 3,
  มีนาคม: 3,
  "เม.ย.": 4,
  "เม.ย": 4,
  เมษายน: 4,
  "พ.ค.": 5,
  "พ.ค": 5,
  พฤษภาคม: 5,
  "มิ.ย.": 6,
  "มิ.ย": 6,
  มิถุนายน: 6,
  "ก.ค.": 7,
  "ก.ค": 7,
  กรกฎาคม: 7,
  "ส.ค.": 8,
  "ส.ค": 8,
  สิงหาคม: 8,
  "ก.ย.": 9,
  "ก.ย": 9,
  กันยายน: 9,
  "ต.ค.": 10,
  "ต.ค": 10,
  ตุลาคม: 10,
  "พ.ย.": 11,
  "พ.ย": 11,
  พฤศจิกายน: 11,
  "ธ.ค.": 12,
  "ธ.ค": 12,
  ธันวาคม: 12,
};

const ENGLISH_MONTHS: Readonly<Record<string, number>> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function toAsciiDigits(input: string): string {
  return input.replace(/[๐-๙]/g, (ch) => THAI_DIGITS_MAP[ch] ?? ch);
}

/**
 * Strips formatting from a Thai national ID and converts Thai digits to ASCII.
 * Returns the 13-digit string if length === 13, otherwise null.
 */
export function normalizeThaiNationalId(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const digits = toAsciiDigits(raw).replace(/\D/g, "");
  return digits.length === 13 ? digits : null;
}

/**
 * Validates a 13-digit Thai national ID using the official Modulus-11 check digit algorithm.
 */
export function isValidThaiNationalId(raw: string | null | undefined): boolean {
  const digits = normalizeThaiNationalId(raw);
  if (!digits) return false;
  if (/^(\d)\1{12}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(digits[i]) * (13 - i);
  }
  const expectedCheckDigit = (11 - (sum % 11)) % 10;
  return expectedCheckDigit === Number(digits[12]);
}

function normalizeYearToCe(rawYear: number): number {
  return rawYear >= 2400 ? rawYear - 543 : rawYear;
}

function formatValidatedIsoDate(
  rawYear: number,
  month: number,
  day: number,
  maxYear: number = new Date().getUTCFullYear(),
): string | null {
  const year = normalizeYearToCe(rawYear);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    year > maxYear ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

/**
 * Normalizes a birthdate string (ISO YYYY-MM-DD, DD/MM/YYYY, English `22 Mar. 1957`,
 * or Thai Buddhist Era `15 ม.ค. 2545` / `2545-01-15`) into a validated Gregorian ISO date (`YYYY-MM-DD`).
 */
export function normalizeBirthdateToIso(
  raw: string | null | undefined,
  maxYear: number = new Date().getUTCFullYear(),
): string | null {
  if (!raw) return null;
  const cleaned = toAsciiDigits(raw).trim().replace(/\s+/g, " ");
  if (!cleaned) return null;

  // 1. YYYY-MM-DD or YYYY/MM/DD (supports both CE and BE years)
  const isoMatch = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    return formatValidatedIsoDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
      maxYear,
    );
  }

  // 2. DD/MM/YYYY or DD-MM-YYYY (supports both CE and BE years)
  const dmyMatch = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    return formatValidatedIsoDate(
      Number(dmyMatch[3]),
      Number(dmyMatch[2]),
      Number(dmyMatch[1]),
      maxYear,
    );
  }

  // 3. DD <Thai or English Month> YYYY (e.g. "15 ม.ค. 2545", "22 Mar. 1957")
  const namedDmyMatch = cleaned.match(/^(\d{1,2})\s+([^\d\s,]+)\s+(\d{4})$/);
  if (namedDmyMatch) {
    const day = Number(namedDmyMatch[1]);
    const rawMonth = namedDmyMatch[2].trim();
    const year = Number(namedDmyMatch[3]);
    const month =
      THAI_MONTHS[rawMonth] ??
      ENGLISH_MONTHS[rawMonth.toLowerCase().replace(/\.$/, "")];
    if (month) {
      return formatValidatedIsoDate(year, month, day, maxYear);
    }
  }

  // 4. <English Month> DD, YYYY (e.g. "Mar 22, 1957")
  const namedMdyMatch = cleaned.match(/^([A-Za-z]+\.?)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (namedMdyMatch) {
    const rawMonth = namedMdyMatch[1].toLowerCase().replace(/\.$/, "");
    const month = ENGLISH_MONTHS[rawMonth];
    if (month) {
      return formatValidatedIsoDate(
        Number(namedMdyMatch[3]),
        month,
        Number(namedMdyMatch[2]),
        maxYear,
      );
    }
  }

  return null;
}

function hmacSha256Hex(pepper: string, value: string): string {
  return crypto.createHmac("sha256", pepper).update(value, "utf8").digest("hex");
}

export function evaluateAge20Plus(
  birthdate: string | undefined,
  now: Date = new Date(),
): { isAge20Plus: boolean; birthYear: number | null } {
  const iso = normalizeBirthdateToIso(birthdate, now.getUTCFullYear());
  if (!iso) {
    return { isAge20Plus: false, birthYear: null };
  }
  const [yStr, mStr, dStr] = iso.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);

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
  const cleanProvider = claims.provider?.trim();
  const refPrefix = cleanProvider || "ref";

  const normalizedPid = normalizeThaiNationalId(claims.nationalId);
  const dedupInput = normalizedPid ? `pid:${normalizedPid}` : `sub:${cleanSub}`;
  const { isAge20Plus, birthYear } = evaluateAge20Plus(claims.birthdate, now);

  return {
    providerReferenceHash: hmacSha256Hex(cleanPepper, `${refPrefix}:${cleanSub}`),
    duplicateSignalHash: hmacSha256Hex(cleanPepper, dedupInput),
    isAge20Plus,
    birthYear,
  };
}
