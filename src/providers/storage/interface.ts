export const ALLOWED_ETHICS_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
] as const;

export const MAX_ETHICS_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export function validatePrivateFileUpload(input: {
  mimeType: string;
  sizeBytes: number;
}): { valid: boolean; reason?: string } {
  if (
    !(ALLOWED_ETHICS_MIME_TYPES as readonly string[]).includes(input.mimeType)
  ) {
    return { valid: false, reason: "unsupported_mime_type" };
  }
  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes <= 0) {
    return { valid: false, reason: "invalid_file_size" };
  }
  if (input.sizeBytes > MAX_ETHICS_FILE_BYTES) {
    return { valid: false, reason: "file_too_large" };
  }
  return { valid: true };
}

export interface FileStorageProvider {
  readonly providerName: string;
  readonly isMock: boolean;

  createSignedUploadUrl(input: {
    bucket: string;
    path: string;
    mimeType: string;
    sizeBytes: number;
    expiresInSeconds: number;
  }): Promise<{ uploadUrl: string; path: string; isMock: boolean }>;

  createSignedDownloadUrl(input: {
    bucket: string;
    path: string;
    expiresInSeconds: number;
  }): Promise<{ downloadUrl: string; expiresAt: string; isMock: boolean }>;

  deletePrivateObject(input: { bucket: string; path: string }): Promise<void>;
}
