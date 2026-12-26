export const DOCUMENTS_BUCKET = "documents";
export const MAINTENANCE_PHOTOS_BUCKET = "maintenance-photos";
/** Intentionally public marketing/brand assets (logos, listing/property photos, avatars). */
export const PUBLIC_MEDIA_BUCKET = "public-media";

/** Path segments under an org folder that belong in public-media (not private documents). */
export const PUBLIC_MEDIA_ORG_CATEGORIES = [
  "branding",
  "property-photos",
  "listing-media",
  "owner-photos",
  "tenant-photos"
] as const;

export function extractStorageObjectPath(
  fileUrlOrPath: string,
  bucket: string = DOCUMENTS_BUCKET
): string | null {
  const trimmed = fileUrlOrPath.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const storageScheme = trimmed.match(new RegExp(`^storage://${bucket}/(.+)$`, "i"));
  if (storageScheme?.[1]) {
    return decodeURIComponent(storageScheme[1]);
  }

  const objectMatch = trimmed.match(
    new RegExp(`/storage/v1/object/(?:public|authenticated|sign)/${bucket}/([^?]+)`, "i")
  );
  if (objectMatch?.[1]) {
    return decodeURIComponent(objectMatch[1]);
  }

  if (!trimmed.includes("://") && !trimmed.startsWith("/")) {
    const withoutBucketPrefix = trimmed.replace(new RegExp(`^${bucket}/`, "i"), "");
    return withoutBucketPrefix.length > 0 ? withoutBucketPrefix : null;
  }

  return null;
}

export function assertObjectPathInOrganization(
  objectPath: string,
  organizationId: string
): boolean {
  const normalized = objectPath.replace(/^\/+/, "");
  if (/[\\\r\n]/.test(normalized) || normalized.split("/").some(segment => segment === "." || segment === "..")) {
    return false;
  }
  return (
    normalized === organizationId ||
    normalized.startsWith(`${organizationId}/`)
  );
}

export function toStoredDocumentsRef(objectPath: string): string {
  return objectPath.replace(/^\/+/, "");
}

export function documentAuthenticatedFileHref(documentId: string): string {
  return `/api/documents/${documentId}/file`;
}
