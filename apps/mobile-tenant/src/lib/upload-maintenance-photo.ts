import { supabase } from "./supabase";

const BUCKET = "maintenance-photos";

export function resolveMaintenancePhotoFormat(
  mimeType: string | null | undefined,
  uri: string
): { ext: string; contentType: string } {
  const mime = mimeType?.toLowerCase() ?? "";
  if (mime.includes("png") || uri.toLowerCase().endsWith(".png")) {
    return { ext: "png", contentType: "image/png" };
  }
  if (mime.includes("webp") || uri.toLowerCase().endsWith(".webp")) {
    return { ext: "webp", contentType: "image/webp" };
  }
  if (mime.includes("gif") || uri.toLowerCase().endsWith(".gif")) {
    return { ext: "gif", contentType: "image/gif" };
  }
  if (mime.includes("heic") || uri.toLowerCase().endsWith(".heic")) {
    return { ext: "heic", contentType: "image/heic" };
  }
  return { ext: "jpg", contentType: "image/jpeg" };
}

export function buildMaintenancePhotoObjectPath(
  organizationId: string,
  userId: string,
  ext: string,
  uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
): string {
  return `${organizationId}/maintenance/${userId}/${uniqueSuffix}.${ext}`;
}

export async function uploadMaintenancePhoto(
  uri: string,
  organizationId: string,
  userId: string,
  mimeType?: string | null
): Promise<string> {
  const response = await fetch(uri);
  const body = await response.arrayBuffer();
  if (body.byteLength === 0) {
    throw new Error("EMPTY_PHOTO");
  }
  const { ext, contentType } = resolveMaintenancePhotoFormat(mimeType, uri);
  const path = buildMaintenancePhotoObjectPath(organizationId, userId, ext);
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, {
    contentType,
    upsert: false
  });

  if (error) {
    throw error;
  }

  // Store object path (NHO-41). Clients receive short-lived signed URLs from the API.
  return path;
}

export async function deleteMaintenancePhotos(paths: string[]): Promise<void> {
  const uniquePaths = [...new Set(paths.filter((path) => path.length > 0))];
  if (uniquePaths.length === 0) {
    return;
  }

  try {
    await supabase.storage.from(BUCKET).remove(uniquePaths);
  } catch {
    // Best-effort cleanup. Cancel can be retried if the delete does not complete.
  }
}
