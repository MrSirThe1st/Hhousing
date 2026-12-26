import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  DOCUMENTS_BUCKET,
  extractStorageObjectPath,
  assertObjectPathInOrganization,
  toStoredDocumentsRef,
  MAINTENANCE_PHOTOS_BUCKET
} from "./documents-storage-paths";

export {
  DOCUMENTS_BUCKET,
  MAINTENANCE_PHOTOS_BUCKET,
  extractStorageObjectPath,
  assertObjectPathInOrganization,
  toStoredDocumentsRef
};

const DEFAULT_SIGNED_URL_EXPIRES_SECONDS = 60;

export function createSupabaseServiceRoleClient(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase service role is not configured");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

export async function createSignedStorageUrl(input: {
  bucket?: string;
  objectPath: string;
  expiresInSeconds?: number;
  download?: string;
  client?: SupabaseClient;
}): Promise<string> {
  const client = input.client ?? createSupabaseServiceRoleClient();
  const bucket = input.bucket ?? DOCUMENTS_BUCKET;
  const expiresIn = input.expiresInSeconds ?? DEFAULT_SIGNED_URL_EXPIRES_SECONDS;

  const { data, error } = await client.storage
    .from(bucket)
    .createSignedUrl(input.objectPath, expiresIn, input.download ? { download: input.download } : undefined);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? "Failed to create signed URL");
  }

  return data.signedUrl;
}

export async function downloadStorageObject(input: {
  bucket?: string;
  objectPath: string;
  client?: SupabaseClient;
}): Promise<{ bytes: ArrayBuffer; contentType: string | null }> {
  const client = input.client ?? createSupabaseServiceRoleClient();
  const bucket = input.bucket ?? DOCUMENTS_BUCKET;

  const { data, error } = await client.storage.from(bucket).download(input.objectPath);
  if (error || !data) {
    throw new Error(error?.message ?? "Failed to download storage object");
  }

  return {
    bytes: await data.arrayBuffer(),
    contentType: data.type || null
  };
}
