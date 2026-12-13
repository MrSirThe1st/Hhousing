import { createSupabaseBrowserClient } from "../supabase/browser";
import { PUBLIC_MEDIA_BUCKET } from "./documents-storage-paths";

/**
 * Browser upload into the intentional public-media bucket.
 * Returns a durable public CDN URL suitable for logos, listings, and avatars.
 */
export async function uploadPublicMediaBrowser(objectPath: string, file: File): Promise<string> {
  const supabase = createSupabaseBrowserClient();
  const { error: uploadError } = await supabase.storage.from(PUBLIC_MEDIA_BUCKET).upload(objectPath, file);

  if (uploadError) {
    if (uploadError.message.toLowerCase().includes("row-level security policy")) {
      throw new Error(
        `Téléchargement bloqué par Supabase Storage RLS. Ajoutez une policy INSERT pour le bucket '${PUBLIC_MEDIA_BUCKET}'.`
      );
    }
    throw new Error(uploadError.message);
  }

  const {
    data: { publicUrl }
  } = supabase.storage.from(PUBLIC_MEDIA_BUCKET).getPublicUrl(objectPath);

  return publicUrl;
}
