import { extractStorageObjectPath, MAINTENANCE_PHOTOS_BUCKET } from "./documents-storage-paths";

export const MAINTENANCE_PHOTO_FOLDER = "maintenance";

export type MaintenancePhotoExportDecision =
  | { action: "include"; objectPath: string }
  | { action: "withhold"; reason: "storage_path_not_organization_scoped" }
  | { action: "reject"; reason: "contested_or_unsafe_path" };

/** Decode once and reject traversal. User id is not an ownership signal. */
export function decodeStoragePath(objectPath: string): string | null {
  let decoded = objectPath.trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    return null;
  }
  if (
    decoded.length === 0 ||
    decoded.includes("..") ||
    decoded.startsWith("/") ||
    decoded.includes("\\") ||
    decoded.includes("\0")
  ) {
    return null;
  }
  const parts = decoded.split("/");
  if (parts.some((part) => part.length === 0)) {
    return null;
  }
  return parts.join("/");
}

/**
 * Ownership is the organization segment plus the maintenance folder.
 * A later user-id segment does not grant or deny access.
 */
export function isOrganizationScopedMaintenancePhoto(objectPath: string, organizationId: string): boolean {
  const decoded = decodeStoragePath(objectPath);
  if (!decoded) {
    return false;
  }
  const [organization, folder, ...rest] = decoded.split("/");
  return organization === organizationId && folder === MAINTENANCE_PHOTO_FOLDER && rest.length > 0;
}

/**
 * Tenant attachments must stay in the caller's organization folder and user id.
 * Operators still read organization-scoped photos through signed URLs.
 */
export function isOwnedOrganizationMaintenancePhoto(
  objectPath: string,
  organizationId: string,
  userId: string
): boolean {
  const decoded = decodeStoragePath(objectPath);
  if (!decoded) {
    return false;
  }
  const [organization, folder, ownerId, ...rest] = decoded.split("/");
  return (
    organization === organizationId &&
    folder === MAINTENANCE_PHOTO_FOLDER &&
    ownerId === userId &&
    rest.length > 0
  );
}

/**
 * One object key for every stored spelling.
 * `storage://`, signed or authenticated URLs, the bucket prefix, and percent-encoding
 * collapse to the decoded object path. A user id is not part of the comparison.
 */
export function canonicalMaintenancePhotoKey(stored: string): string | null {
  const extracted = extractStorageObjectPath(stored, MAINTENANCE_PHOTOS_BUCKET);
  if (!extracted) {
    return null;
  }
  return decodeStoragePath(extracted);
}

/** True when two stored strings name the same maintenance-photos object. */
export function maintenancePhotoKeysContest(stored: string, otherStored: string): boolean {
  const left = canonicalMaintenancePhotoKey(stored);
  const right = canonicalMaintenancePhotoKey(otherStored);
  return left !== null && left === right;
}

export function decideMaintenancePhotoExport(input: {
  objectPath: string | null;
  organizationId: string;
  referencedByOtherOrganization: boolean;
}): MaintenancePhotoExportDecision {
  if (input.objectPath === null) {
    return { action: "reject", reason: "contested_or_unsafe_path" };
  }
  const decoded = decodeStoragePath(input.objectPath);
  if (!decoded) {
    return { action: "reject", reason: "contested_or_unsafe_path" };
  }
  if (!isOrganizationScopedMaintenancePhoto(decoded, input.organizationId)) {
    return { action: "withhold", reason: "storage_path_not_organization_scoped" };
  }
  if (input.referencedByOtherOrganization) {
    return { action: "reject", reason: "contested_or_unsafe_path" };
  }
  return { action: "include", objectPath: decoded };
}
