import {
  DOCUMENTS_BUCKET,
  extractStorageObjectPath,
  PUBLIC_MEDIA_BUCKET,
  PUBLIC_MEDIA_ORG_CATEGORIES,
  toStoredDocumentsRef
} from "./documents-storage-paths";
import { createSignedStorageUrl } from "./documents-storage";

const DEFAULT_DISPLAY_SIGNED_SECONDS = 60 * 60;

export { PUBLIC_MEDIA_BUCKET, PUBLIC_MEDIA_ORG_CATEGORIES };

export function buildPublicMediaObjectPath(
  organizationId: string,
  category: (typeof PUBLIC_MEDIA_ORG_CATEGORIES)[number],
  fileName: string
): string {
  const safeName = fileName.replace(/\s+/g, "-");
  return `${organizationId}/${category}/${Date.now()}-${safeName}`;
}

export function buildPublicMediaAvatarPath(userId: string, fileName: string): string {
  const safeName = fileName.replace(/\s+/g, "-");
  return `users/${userId}/avatar/${Date.now()}-${safeName}`;
}

/**
 * Defense-in-depth check mirroring migration 0070 write policies.
 * Org media: {orgId}/{allowedCategory}/...
 * Avatars: users/{userId}/avatar/...
 */
export function isAuthorizedPublicMediaWritePath(
  objectPath: string,
  input: { organizationIds: readonly string[]; userId: string | null }
): boolean {
  const normalized = objectPath.replace(/^\/+/, "");
  const parts = normalized.split("/").filter((part) => part.length > 0);
  if (parts.length < 3) {
    return false;
  }

  if (parts[0] === "users") {
    return (
      input.userId !== null &&
      parts[1] === input.userId &&
      parts[2] === "avatar"
    );
  }

  const organizationId = parts[0] ?? "";
  const category = parts[1] ?? "";
  return (
    input.organizationIds.includes(organizationId) &&
    (PUBLIC_MEDIA_ORG_CATEGORIES as readonly string[]).includes(category)
  );
}

export function buildPublicMediaObjectPathForListing(
  organizationId: string,
  unitId: string,
  slot: string,
  fileName: string
): string {
  const safeName = fileName.replace(/\s+/g, "-");
  return `${organizationId}/listing-media/${unitId}/${Date.now()}-${slot}-${safeName}`;
}

export function buildPublicObjectUrl(bucket: string, objectPath: string): string | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  if (!supabaseUrl) {
    return null;
  }
  const normalized = objectPath.replace(/^\/+/, "");
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/${normalized}`;
}

function isPublicMediaCategoryPath(objectPath: string): boolean {
  const normalized = objectPath.replace(/^\/+/, "");
  if (normalized.startsWith("users/avatar/") || normalized.startsWith("users/")) {
    return true;
  }
  const parts = normalized.split("/");
  if (parts.length < 2) {
    return false;
  }
  return (PUBLIC_MEDIA_ORG_CATEGORIES as readonly string[]).includes(parts[1] ?? "");
}

/**
 * Resolve a stored media ref for browser/email display after documents privatisation.
 * - public-media paths/URLs → durable public CDN URL
 * - documents paths/legacy public URLs → short-lived signed URL
 * - other https URLs → returned unchanged
 */
export async function resolveDisplayMediaUrl(
  urlOrPath: string | null | undefined,
  options?: { expiresInSeconds?: number }
): Promise<string | null> {
  if (!urlOrPath || urlOrPath.trim().length === 0) {
    return null;
  }

  const trimmed = urlOrPath.trim();
  const publicMediaPath = extractStorageObjectPath(trimmed, PUBLIC_MEDIA_BUCKET);
  if (publicMediaPath) {
    return buildPublicObjectUrl(PUBLIC_MEDIA_BUCKET, publicMediaPath) ?? trimmed;
  }

  const documentsPath = extractStorageObjectPath(trimmed, DOCUMENTS_BUCKET);
  if (documentsPath) {
    // Legacy public marketing assets still under documents: prefer public URL construction
    // only when they look like intentional public categories AND we can still use signed access.
    try {
      return await createSignedStorageUrl({
        bucket: DOCUMENTS_BUCKET,
        objectPath: documentsPath,
        expiresInSeconds: options?.expiresInSeconds ?? DEFAULT_DISPLAY_SIGNED_SECONDS
      });
    } catch {
      if (isPublicMediaCategoryPath(documentsPath)) {
        const legacyPublic = buildPublicObjectUrl(DOCUMENTS_BUCKET, documentsPath);
        if (legacyPublic) {
          return legacyPublic;
        }
      }
      return trimmed;
    }
  }

  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }

  // Bare path without scheme: treat as documents object path (private).
  const barePath = toStoredDocumentsRef(trimmed);
  try {
    return await createSignedStorageUrl({
      bucket: DOCUMENTS_BUCKET,
      objectPath: barePath,
      expiresInSeconds: options?.expiresInSeconds ?? DEFAULT_DISPLAY_SIGNED_SECONDS
    });
  } catch {
    return trimmed;
  }
}

export async function resolveDisplayMediaUrls(
  urls: string[],
  options?: { expiresInSeconds?: number }
): Promise<string[]> {
  return Promise.all(
    urls.map(async (url) => (await resolveDisplayMediaUrl(url, options)) ?? url)
  );
}
