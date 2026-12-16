"use client";

import { useEffect } from "react";

type TawkApi = {
  hideWidget?: () => void;
  showWidget?: () => void;
};

/**
 * Maintenance is often served by a rewrite, so the browser URL is not /maintenance
 * and a chat widget loaded on a previous page can stay on screen. Hide it while
 * this page is mounted, then restore it for the next screen.
 */
export default function SuppressEmbeddedChat(): null {
  useEffect(() => {
    const view = window as Window & { Tawk_API?: TawkApi };
    const hide = (): void => {
      view.Tawk_API?.hideWidget?.();
    };
    hide();
    const timer = window.setInterval(hide, 200);
    const stop = window.setTimeout(() => window.clearInterval(timer), 4000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(stop);
      view.Tawk_API?.showWidget?.();
    };
  }, []);

  return null;
}
