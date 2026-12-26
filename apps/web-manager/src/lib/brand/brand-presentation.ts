import type { Brand } from "@hhousing/domain";

/** Tokens enough for NHO-11 choke points (logo, tawk, support, chrome). */
export type BrandPresentation = {
  id: string;
  slug: string;
  displayName: string;
  primaryColor: string;
  logoUrl: string | null;
  logoDarkUrl: string | null;
  faviconUrl: string | null;
  supportEmail: string | null;
  tawkPropertyId: string | null;
  tawkWidgetId: string | null;
  isHarakaDirect: boolean;
  /** True when public operator self-serve is allowed on this host. */
  allowsPublicRegistration: boolean;
};

export function applyResellerPresentation(
  presentation: BrandPresentation,
  reseller: {
    displayName: string;
    primaryColor: string | null;
    logoUrl: string | null;
    logoDarkUrl: string | null;
    faviconUrl: string | null;
    supportEmail: string | null;
  }
): BrandPresentation {
  return {
    ...presentation,
    displayName: reseller.displayName || presentation.displayName,
    primaryColor: reseller.primaryColor || presentation.primaryColor,
    logoUrl: reseller.logoUrl || presentation.logoUrl,
    logoDarkUrl: reseller.logoDarkUrl || presentation.logoDarkUrl,
    faviconUrl: reseller.faviconUrl || presentation.faviconUrl,
    supportEmail: reseller.supportEmail || presentation.supportEmail
  };
}

export function toBrandPresentation(
  brand: Brand,
  options?: { allowsPublicRegistration?: boolean }
): BrandPresentation {
  const isHarakaDirect = brand.slug === "haraka";
  return {
    id: brand.id,
    slug: brand.slug,
    displayName: brand.displayName,
    primaryColor: brand.primaryColor,
    logoUrl: brand.logoUrl,
    logoDarkUrl: brand.logoDarkUrl,
    faviconUrl: brand.faviconUrl,
    supportEmail: brand.supportEmail,
    tawkPropertyId: brand.tawkPropertyId,
    tawkWidgetId: brand.tawkWidgetId,
    isHarakaDirect,
    allowsPublicRegistration:
      options?.allowsPublicRegistration ?? isHarakaDirect
  };
}

/** Safe defaults when brand schema is unavailable — chrome only, not host authorization. */
export function harakaInterimPresentation(): BrandPresentation {
  return {
    id: "brand_haraka",
    slug: "haraka",
    displayName: "Haraka Property",
    primaryColor: "#0063FE",
    logoUrl: null,
    logoDarkUrl: null,
    faviconUrl: null,
    supportEmail:
      process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "tickets@haraka.p.tawk.email",
    tawkPropertyId:
      process.env.NEXT_PUBLIC_TAWK_PROPERTY_ID?.trim() || "6a732b3e2502921d483ec339",
    tawkWidgetId: process.env.NEXT_PUBLIC_TAWK_WIDGET_ID?.trim() || "1jvgcml3v",
    isHarakaDirect: true,
    allowsPublicRegistration: true
  };
}

/**
 * Neutral chrome for unknown / inactive hosts — must not impersonate Haraka.
 * Auth still uses host allowlist separately; Tawk stays unloaded.
 */
export function hostNotAllowedPresentation(): BrandPresentation {
  return {
    id: "__host_not_allowlisted__",
    slug: "unknown",
    displayName: "Site",
    primaryColor: "#334155",
    logoUrl: null,
    logoDarkUrl: null,
    faviconUrl: null,
    supportEmail: null,
    tawkPropertyId: null,
    tawkWidgetId: null,
    isHarakaDirect: false,
    allowsPublicRegistration: false
  };
}
