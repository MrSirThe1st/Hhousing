"use client";

import { LEGAL_SITE_NAME, LEGAL_SUPPORT_EMAIL } from "../lib/legal/site-legal";

declare global {
  interface Window {
    Tawk_API?: {
      maximize?: () => void;
      toggle?: () => void;
      popup?: () => void;
    };
  }
}

export default function ContactBillingSupportButton(): React.ReactElement {
  function handleClick(): void {
    const api = window.Tawk_API;
    if (api?.maximize) {
      api.maximize();
      return;
    }
    if (api?.toggle) {
      api.toggle();
      return;
    }
    const subject = encodeURIComponent(`Support facturation — ${LEGAL_SITE_NAME}`);
    window.location.href = `mailto:${LEGAL_SUPPORT_EMAIL}?subject=${subject}`;
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="hh-btn hh-btn-primary"
    >
      Contacter le support Haraka
    </button>
  );
}
