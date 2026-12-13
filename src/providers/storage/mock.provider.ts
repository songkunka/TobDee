import {
  validatePrivateFileUpload,
  type FileStorageProvider,
} from "./interface";

export class MockStorageProvider implements FileStorageProvider {
  readonly providerName = "mock_private_storage";
  readonly isMock = true;
  private readonly objects = new Set<string>();

  async createSignedUploadUrl(input: {
    bucket: string;
    path: string;
    mimeType: string;
    sizeBytes: number;
    expiresInSeconds: number;
  }): Promise<{ uploadUrl: string; path: string; isMock: boolean }> {
    const check = validatePrivateFileUpload({
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
    });
    if (!check.valid) {
      throw new Error(`Invalid private upload: ${check.reason}`);
    }

    this.objects.add(`${input.bucket}/${input.path}`);
    return {
      uploadUrl: `https://mock-storage.local/upload/${encodeURIComponent(input.bucket)}/${encodeURIComponent(input.path)}?ttl=${input.expiresInSeconds}`,
      path: input.path,
      isMock: true,
    };
  }

  async createSignedDownloadUrl(input: {
    bucket: string;
    path: string;
    expiresInSeconds: number;
  }): Promise<{ downloadUrl: string; expiresAt: string; isMock: boolean }> {
    const expiresAt = new Date(
      Date.now() + input.expiresInSeconds * 1000,
    ).toISOString();
    return {
      downloadUrl: `https://mock-storage.local/download/${encodeURIComponent(input.bucket)}/${encodeURIComponent(input.path)}?expires=${encodeURIComponent(expiresAt)}`,
      expiresAt,
      isMock: true,
    };
  }

  async deletePrivateObject(input: {
    bucket: string;
    path: string;
  }): Promise<void> {
    this.objects.delete(`${input.bucket}/${input.path}`);
  }
}
