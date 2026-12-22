import { createSupabaseAdminClient } from "@/lib/supabase/v1";
import {
  validatePrivateFileUpload,
  type FileStorageProvider,
} from "./interface";

export class SupabaseStorageProvider implements FileStorageProvider {
  readonly providerName = "supabase_storage";
  readonly isMock = false;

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

    const client = createSupabaseAdminClient();
    if (!client) {
      throw new Error("Supabase admin client is not configured.");
    }

    const { data, error } = await client.storage
      .from(input.bucket)
      .createSignedUploadUrl(input.path);

    if (error || !data) {
      throw new Error(`Failed to create signed upload URL: ${error?.message ?? "unknown"}`);
    }

    return {
      uploadUrl: data.signedUrl,
      path: data.path,
      isMock: false,
    };
  }

  async createSignedDownloadUrl(input: {
    bucket: string;
    path: string;
    expiresInSeconds: number;
  }): Promise<{ downloadUrl: string; expiresAt: string; isMock: boolean }> {
    const client = createSupabaseAdminClient();
    if (!client) {
      throw new Error("Supabase admin client is not configured.");
    }

    const { data, error } = await client.storage
      .from(input.bucket)
      .createSignedUrl(input.path, input.expiresInSeconds, { download: true });

    if (error || !data) {
      throw new Error(`Failed to create signed download URL: ${error?.message ?? "unknown"}`);
    }

    return {
      downloadUrl: data.signedUrl,
      expiresAt: new Date(
        Date.now() + input.expiresInSeconds * 1000,
      ).toISOString(),
      isMock: false,
    };
  }

  async deletePrivateObject(input: {
    bucket: string;
    path: string;
  }): Promise<void> {
    const client = createSupabaseAdminClient();
    if (!client) {
      throw new Error("Supabase admin client is not configured.");
    }

    const { error } = await client.storage
      .from(input.bucket)
      .remove([input.path]);

    if (error) {
      throw new Error(`Failed to delete private object: ${error.message}`);
    }
  }
}
