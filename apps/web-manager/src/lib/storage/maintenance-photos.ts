import {
  createSignedStorageUrl,
  extractStorageObjectPath,
  MAINTENANCE_PHOTOS_BUCKET
} from "./documents-storage";

export async function resolveAccessibleMaintenancePhotoUrls(
  photoUrls: string[],
  expiresInSeconds = 60 * 60
): Promise<string[]> {
  return Promise.all(
    photoUrls.map(async (photoUrl) => {
      const objectPath = extractStorageObjectPath(photoUrl, MAINTENANCE_PHOTOS_BUCKET);
      if (!objectPath) {
        return photoUrl;
      }

      try {
        return await createSignedStorageUrl({
          bucket: MAINTENANCE_PHOTOS_BUCKET,
          objectPath,
          expiresInSeconds
        });
      } catch {
        return photoUrl;
      }
    })
  );
}
