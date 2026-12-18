import { supabase } from "./supabase";

const BUCKET = "maintenance-photos";

function extensionFor(mimeType: string | null | undefined, uri: string): { ext: string; contentType: string } {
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

export async function uploadMaintenancePhoto(
  uri: string,
  organizationId: string,
  userId: string,
  mimeType?: string | null
): Promise<string> {
  const response = await fetch(uri);
  const body = await response.arrayBuffer();
  const { ext, contentType } = extensionFor(mimeType, uri);
  const path = `${organizationId}/maintenance/${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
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
