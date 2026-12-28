"use client";

import { useEffect } from "react";

/**
 * Maintenance is often served by a rewrite, so the browser URL is not /maintenance
 * and a chat widget loaded on a previous page can stay on screen. Hide it while
 * this page is mounted, then restore it for the next screen.
 */
export default function SuppressEmbeddedChat(): null {
  useEffect(() => {
    const hide = (): void => {
      window.Tawk_API?.hideWidget?.();
    };
    hide();
    const timer = window.setInterval(hide, 200);
    const stop = window.setTimeout(() => window.clearInterval(timer), 4000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(stop);
      window.Tawk_API?.showWidget?.();
    };
  }, []);

  return null;
}
