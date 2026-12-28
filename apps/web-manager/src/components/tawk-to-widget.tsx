"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useOptionalBrand } from "../contexts/brand-context";
import { excludesEmbeddedChat, pauseEmbeddedChat } from "./tawk-visibility";

const DEFAULT_PROPERTY_ID = "6a732b3e2502921d483ec339";
const DEFAULT_WIDGET_ID = "1jvgcml3v";

/**
 * Loads Tawk.to on public + operator surfaces.
 * Prefer brand.tawk* when present.
 * Haraka (or missing brand chrome): env / Haraka defaults.
 * Non-Haraka brands without DB Tawk IDs: widget disabled (ops must set brands.tawk_*).
 * Excluded from invitation, password setup, recovery, admin and maintenance routes.
 * During a maintenance rewrite the
 * browser URL stays on the original path, so the root layout also skips this
 * widget when middleware sets x-hh-maintenance-page.
 * Hidden in the Electron desktop shell — Tawk's session API rejects the
 * 127.0.0.1 renderer origin (CORS / 400), and support already falls back to mailto.
 */
export default function TawkToWidget(): React.ReactElement | null {
  const pathname = usePathname();
  const brand = useOptionalBrand();
  const [browserEnabled, setBrowserEnabled] = useState(false);
  const excluded = excludesEmbeddedChat(pathname);

  useEffect(() => {
    setBrowserEnabled(!window.desktop);
  }, []);

  useEffect(() => {
    if (excluded && !window.desktop && window.Tawk_API) {
      return pauseEmbeddedChat(window.Tawk_API);
    }
  }, [excluded]);

  if (!browserEnabled || excluded) {
    return null;
  }

  const brandPropertyId = brand?.tawkPropertyId?.trim() || null;
  const brandWidgetId = brand?.tawkWidgetId?.trim() || null;
  const isHarakaDirect = brand?.isHarakaDirect !== false;

  let propertyId: string | null = brandPropertyId;
  let widgetId: string | null = brandWidgetId;

  if (!propertyId || !widgetId) {
    if (isHarakaDirect) {
      propertyId =
        propertyId
        || process.env.NEXT_PUBLIC_TAWK_PROPERTY_ID?.trim()
        || DEFAULT_PROPERTY_ID;
      widgetId =
        widgetId
        || process.env.NEXT_PUBLIC_TAWK_WIDGET_ID?.trim()
        || DEFAULT_WIDGET_ID;
    } else {
      // Synthetic Orbit / reseller brands: no Haraka fallback — ops sets DB IDs.
      return null;
    }
  }

  if (!propertyId || !widgetId) {
    return null;
  }

  const src = `https://embed.tawk.to/${propertyId}/${widgetId}`;

  return (
    <Script id="tawk-to" strategy="afterInteractive">{`
var Tawk_API=Tawk_API||{}, Tawk_LoadStart=new Date();
(function(){
  var s1=document.createElement("script"),s0=document.getElementsByTagName("script")[0];
  s1.async=true;
  s1.src='${src}';
  s1.charset='UTF-8';
  s1.setAttribute('crossorigin','*');
  s0.parentNode.insertBefore(s1,s0);
})();
    `}</Script>
  );
}
