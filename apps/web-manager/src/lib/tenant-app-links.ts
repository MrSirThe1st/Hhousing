export const unpublished = "L’application Mon Espace n’est pas encore disponible publiquement. Contactez votre gestionnaire pour y accéder.";

export function releaseUrl(value?: string, store?: "apple" | "google"): string | undefined {
  if (!value?.trim()) return;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password || url.port) return;
    if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || /^\/(invite|mobile-app|login)\/?$/.test(url.pathname)) return;
    if (store === "google" && url.hostname !== "play.google.com") return;
    if (store === "apple" || url.hostname === "apps.apple.com") {
      if (url.hostname !== "apps.apple.com" || !/\/app\/(?:[^/]+\/)?id\d+\/?$/.test(url.pathname)) return;
    } else if (store === "google" || url.hostname === "play.google.com") {
      if (url.hostname !== "play.google.com" || url.pathname !== "/store/apps/details" ||
          !/^[\w]+(?:\.[\w]+)+$/.test(url.searchParams.get("id") ?? "")) return;
    }
    if (url.pathname === "/" && !url.search) return;
    return url.href;
  } catch { return; }
}

export function tenantDownloads() {
  const apple = releaseUrl(process.env.NEXT_PUBLIC_TENANT_APP_STORE_URL, "apple");
  const google = releaseUrl(process.env.NEXT_PUBLIC_TENANT_PLAY_STORE_URL, "google");
  const direct = releaseUrl(process.env.NEXT_PUBLIC_TENANT_DOWNLOAD || process.env.TENANT_APP_DOWNLOAD_URL);
  return { apple, google, direct };
}
