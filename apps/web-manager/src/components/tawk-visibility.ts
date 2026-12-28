const passwordAndInvitationPaths = new Set([
  "/invite",
  "/tenant/activate",
  "/activate",
  "/activate-reseller-admin",
  "/team-invite",
  "/owner-portal/invite",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/tenant/reset-password"
]);

export function excludesEmbeddedChat(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "");
  return path.startsWith("/admin")
    || path.startsWith("/reseller")
    || path === "/maintenance"
    || passwordAndInvitationPaths.has(path);
}

export type ChatApi = {
  maximize?: () => void;
  toggle?: () => void;
  popup?: () => void;
  hideWidget?: () => void;
  showWidget?: () => void;
  shutdown?: () => void;
  start?: (options: { showWidget: boolean }) => void;
  onLoad?: () => void;
};

declare global {
  interface Window {
    Tawk_API?: ChatApi;
  }
}

// Removing a Next Script does not unload a widget started on an earlier route.
export function pauseEmbeddedChat(api: ChatApi): () => void {
  const previous = api.onLoad;
  const pause = (): void => {
    api.hideWidget?.();
    api.shutdown?.();
  };
  const onLoad = (): void => {
    previous?.call(api);
    pause();
  };
  api.onLoad = onLoad;
  pause();
  return () => {
    if (api.onLoad === onLoad) api.onLoad = previous;
    if (api.start) api.start({ showWidget: true });
    else api.showWidget?.();
  };
}
