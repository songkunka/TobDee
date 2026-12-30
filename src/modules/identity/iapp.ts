import crypto from "node:crypto";
import {
  isValidThaiNationalId,
  normalizeBirthdateToIso,
  normalizeThaiNationalId,
  type RawVerifiedIdentityClaims,
} from "./data-minimization";

export const DEFAULT_IAPP_API_BASE_URL = "https://api.iapp.co.th";
export const MAX_KYC_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const DEFAULT_IAPP_FACE_MATCH_THRESHOLD = 37;
export const DEFAULT_IAPP_LIVENESS_MIN_SCORE = 0.7;

export const ALLOWED_KYC_IMAGE_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedKycImageMime = (typeof ALLOWED_KYC_IMAGE_MIMES)[number];

type EnvSource = Readonly<Record<string, string | undefined>>;

export interface IappConfig {
  apiKey: string;
  apiBaseUrl: string;
  faceMatchThreshold: number;
  livenessMinScore: number;
}

export interface ValidatedKycImage {
  bytes: Uint8Array;
  mimeType: AllowedKycImageMime;
  filename: string;
}

export type IappRejectionReason =
  | "liveness_failed"
  | "face_mismatch"
  | "document_unreadable"
  | "verification_failed";

export interface IappVerificationMetrics {
  livenessScore: number | null;
  faceMatchScore: number | null;
  ocrConfidence: number | null;
}

export type IappVerificationResult =
  | {
      ok: true;
      /** Transient raw claims held ONLY in memory for immediate PDPA minimization. Never persisted or logged. */
      claims: RawVerifiedIdentityClaims;
      metrics: IappVerificationMetrics;
    }
  | {
      ok: false;
      rejectionReason: IappRejectionReason;
      metrics: IappVerificationMetrics;
    };

const EXT_BY_MIME: Readonly<Record<AllowedKycImageMime, string>> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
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

function parseFiniteNumber(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function readIappConfig(source: EnvSource = process.env): IappConfig | null {
  const apiKey = clean(source.IAPP_API_KEY);
  if (!apiKey) return null;

  const rawBase = clean(source.IAPP_API_BASE_URL) ?? DEFAULT_IAPP_API_BASE_URL;
  if (!isValidHttpsUrl(rawBase)) return null;

  return {
    apiKey,
    apiBaseUrl: rawBase.replace(/\/+$/, ""),
    faceMatchThreshold: parseFiniteNumber(
      clean(source.IAPP_FACE_MATCH_THRESHOLD),
      DEFAULT_IAPP_FACE_MATCH_THRESHOLD,
    ),
    livenessMinScore: parseFiniteNumber(
      clean(source.IAPP_LIVENESS_MIN_SCORE),
      DEFAULT_IAPP_LIVENESS_MIN_SCORE,
    ),
  };
}

/**
 * Verifies raw file header magic bytes match the declared image MIME type.
 * Blocks spoofed uploads (e.g. HTML/SVG/PDF renamed as .jpg).
 */
export function matchesKycImageMagicBytes(
  bytes: Uint8Array,
  mimeType: string,
): boolean {
  if (mimeType === "image/jpeg") {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }
  if (mimeType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

function isAllowedKycMime(mime: string): mime is AllowedKycImageMime {
  return (ALLOWED_KYC_IMAGE_MIMES as readonly string[]).includes(mime);
}

/**
 * Validates an uploaded KYC image file in memory:
 * - Allowed MIME types: image/jpeg, image/png, image/webp
 * - File size: 1 byte .. 5 MB
 * - Strict header magic-byte verification
 */
export async function validateKycImageUpload(
  file: unknown,
  fieldName: string,
): Promise<{ ok: true; image: ValidatedKycImage } | { ok: false; reason: string }> {
  if (
    !file ||
    typeof file !== "object" ||
    typeof (file as Blob).arrayBuffer !== "function" ||
    typeof (file as Blob).type !== "string" ||
    typeof (file as Blob).size !== "number"
  ) {
    return { ok: false, reason: "missing_image_file" };
  }

  const blob = file as Blob;
  const mimeType = blob.type.trim().toLowerCase();
  if (!isAllowedKycMime(mimeType)) {
    return { ok: false, reason: "unsupported_image_mime" };
  }

  if (blob.size <= 0 || blob.size > MAX_KYC_IMAGE_BYTES) {
    return { ok: false, reason: "invalid_image_size" };
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.byteLength <= 0 || bytes.byteLength > MAX_KYC_IMAGE_BYTES) {
    return { ok: false, reason: "invalid_image_size" };
  }

  if (!matchesKycImageMagicBytes(bytes, mimeType)) {
    return { ok: false, reason: "invalid_image_signature" };
  }

  return {
    ok: true,
    image: {
      bytes,
      mimeType,
      filename: `${fieldName}.${EXT_BY_MIME[mimeType]}`,
    },
  };
}

function makeBlobFromImage(image: ValidatedKycImage): Blob {
  const copy = new Uint8Array(image.bytes.byteLength);
  copy.set(image.bytes);
  return new Blob([copy], { type: image.mimeType });
}

async function postIappMultipart(
  url: string,
  apiKey: string,
  formData: FormData,
  fetchImpl: typeof fetch,
): Promise<Record<string, unknown>> {
  const response = await fetchImpl(url, {
    method: "POST",
    headers: {
      apikey: apiKey,
      Accept: "application/json",
    },
    body: formData,
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    throw new Error(`iapp_upstream_error:${response.status}`);
  }

  const body: unknown = await response.json().catch(() => null);
  if (!isRecord(body)) {
    throw new Error("iapp_invalid_response");
  }

  return body;
}

/**
 * Executes transient in-memory Thai ID Card OCR + Passive Liveness + Face Verification
 * via iApp Technology v3 API. Never writes ID images, selfies, or raw PII to disk or DB.
 */
export async function verifyWithIapp(
  config: IappConfig,
  input: {
    userId: string;
    idCardFront: ValidatedKycImage;
    selfie: ValidatedKycImage;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<IappVerificationResult> {
  const metrics: IappVerificationMetrics = {
    livenessScore: null,
    faceMatchScore: null,
    ocrConfidence: null,
  };

  // 1. Thai National ID Card OCR (Front)
  const ocrForm = new FormData();
  ocrForm.append("file", makeBlobFromImage(input.idCardFront), input.idCardFront.filename);
  const ocrJson = await postIappMultipart(
    `${config.apiBaseUrl}/v3/store/ekyc/thai-national-id-card/front`,
    config.apiKey,
    ocrForm,
    fetchImpl,
  );

  metrics.ocrConfidence = asNumber(ocrJson.detection_score);

  const rawIdNumber = asString(ocrJson.id_number);
  const idChecksumReportedFalse = ocrJson.id_number_status === false;
  const normalizedPid = normalizeThaiNationalId(rawIdNumber);
  if (!normalizedPid || idChecksumReportedFalse || !isValidThaiNationalId(normalizedPid)) {
    return {
      ok: false,
      rejectionReason: "document_unreadable",
      metrics,
    };
  }

  const birthdateIso =
    normalizeBirthdateToIso(asString(ocrJson.en_dob)) ??
    normalizeBirthdateToIso(asString(ocrJson.th_dob));
  if (!birthdateIso) {
    return {
      ok: false,
      rejectionReason: "document_unreadable",
      metrics,
    };
  }

  // 2. Passive Liveness Detection on Selfie
  const livenessForm = new FormData();
  livenessForm.append("file", makeBlobFromImage(input.selfie), input.selfie.filename);
  const livenessJson = await postIappMultipart(
    `${config.apiBaseUrl}/v3/store/ekyc/face-passive-liveness`,
    config.apiKey,
    livenessForm,
    fetchImpl,
  );

  const rawLivenessScore = asNumber(livenessJson.score);
  const normalizedLivenessScore =
    rawLivenessScore !== null && rawLivenessScore > 1 && rawLivenessScore <= 100
      ? rawLivenessScore / 100
      : rawLivenessScore;
  metrics.livenessScore = normalizedLivenessScore;

  const predict = asString(livenessJson.predict)?.toUpperCase();
  const livenessPassed =
    predict === "REAL" &&
    (normalizedLivenessScore === null ||
      normalizedLivenessScore >= config.livenessMinScore);

  if (!livenessPassed) {
    return {
      ok: false,
      rejectionReason: "liveness_failed",
      metrics,
    };
  }

  // 3. 1:1 Face Verification (Selfie vs ID Card Portrait)
  const faceForm = new FormData();
  faceForm.append("file1", makeBlobFromImage(input.selfie), input.selfie.filename);
  faceForm.append("file2", makeBlobFromImage(input.idCardFront), input.idCardFront.filename);
  const faceJson = await postIappMultipart(
    `${config.apiBaseUrl}/v3/store/ekyc/face-verification`,
    config.apiKey,
    faceForm,
    fetchImpl,
  );

  const faceScore =
    asNumber(faceJson.score) ??
    asNumber(faceJson.percentage) ??
    asNumber(faceJson.confidence);
  metrics.faceMatchScore = faceScore;

  const matchedFlag =
    typeof faceJson.matched === "boolean" ? faceJson.matched : null;
  const effectiveThreshold = Math.max(
    config.faceMatchThreshold,
    asNumber(faceJson.threshold) ?? 0,
  );

  const faceMatched =
    matchedFlag === false
      ? false
      : faceScore !== null
        ? faceScore >= effectiveThreshold && (matchedFlag === null || matchedFlag === true)
        : matchedFlag === true;

  if (!faceMatched) {
    return {
      ok: false,
      rejectionReason: "face_mismatch",
      metrics,
    };
  }

  const attemptRef = crypto.randomUUID();

  return {
    ok: true,
    claims: {
      provider: "iapp",
      providerSubject: attemptRef,
      nationalId: normalizedPid,
      birthdate: birthdateIso,
    },
    metrics,
  };
}
