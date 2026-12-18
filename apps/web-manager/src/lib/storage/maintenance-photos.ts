import {
  createSignedStorageUrl,
  extractStorageObjectPath,
  MAINTENANCE_PHOTOS_BUCKET
} from "./documents-storage";
import { isOrganizationScopedMaintenancePhoto } from "./maintenance-photo-scope";

export async function resolveAccessibleMaintenancePhotoUrls(
  photoUrls: string[],
  organizationId: string,
  expiresInSeconds = 60 * 60
): Promise<string[]> {
  const signed: string[] = [];
  for (const photoUrl of photoUrls) {
    const objectPath = extractStorageObjectPath(photoUrl, MAINTENANCE_PHOTOS_BUCKET);
    if (!objectPath || !isOrganizationScopedMaintenancePhoto(objectPath, organizationId)) {
      continue;
    }
    try {
      signed.push(await createSignedStorageUrl({
        bucket: MAINTENANCE_PHOTOS_BUCKET,
        objectPath,
        expiresInSeconds
      }));
    } catch {
      continue;
    }
  }
  return signed;
}
