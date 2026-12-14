import type { BrandPresentation } from "../brand/brand-presentation";

export const LEGAL_SITE_NAME = "Haraka Property";

export const LEGAL_COMPANY_NAME = "Haraka Property";

export const LEGAL_CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_LEGAL_CONTACT_EMAIL?.trim() || "contact@harakaproperty.com";

/** Tawk.to ticket forwarding inbox — use for product support mailto links. */
export const LEGAL_SUPPORT_EMAIL =
  process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "tickets@haraka.p.tawk.email";

export const LEGAL_PRIVACY_EMAIL =
  process.env.NEXT_PUBLIC_PRIVACY_EMAIL?.trim() || "privacy@harakaproperty.com";

export const LEGAL_LAST_UPDATED = "13 juillet 2026";

export const LEGAL_JURISDICTION = "République Démocratique du Congo";

/**
 * Customer-facing legal/support labels from resolved brand.
 * Synthetic Orbit keeps Haraka legal entity text but uses brand support contact.
 */
export function resolveLegalPresentation(brand: BrandPresentation | null | undefined): {
  siteName: string;
  companyName: string;
  supportEmail: string;
  contactEmail: string;
  privacyEmail: string;
} {
  const supportEmail = brand?.supportEmail?.trim() || LEGAL_SUPPORT_EMAIL;
  return {
    siteName: brand?.displayName?.trim() || LEGAL_SITE_NAME,
    // Legal entity remains Haraka for synthetic Orbit until partner entity copy is approved.
    companyName: LEGAL_COMPANY_NAME,
    supportEmail,
    contactEmail: LEGAL_CONTACT_EMAIL,
    privacyEmail: LEGAL_PRIVACY_EMAIL
  };
}
