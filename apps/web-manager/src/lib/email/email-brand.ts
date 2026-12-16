import type { Brand, Organization } from "@hhousing/domain";

/** Tokens for branded outbound email copy and From display name. */
export type EmailBrandTokens = {
  displayName: string;
  fromName: string;
  primaryColor: string;
  resendFromEmail: string | null;
};

export const DEFAULT_EMAIL_BRAND: EmailBrandTokens = {
  displayName: "Haraka Property",
  fromName: "Haraka Property",
  primaryColor: "#0063FE",
  resendFromEmail: null
};

export function emailBrandFromDomainBrand(brand: Brand): EmailBrandTokens {
  return {
    displayName: brand.displayName,
    fromName: brand.resendFromName?.trim() || brand.displayName,
    primaryColor: brand.primaryColor || DEFAULT_EMAIL_BRAND.primaryColor,
    resendFromEmail: brand.resendFromEmail
  };
}

/**
 * Prefer explicit tokens; else load brand via organization.brandId.
 * Falls back to Haraka interim when schema/org brand is unavailable.
 */
export async function resolveEmailBrandTokens(input: {
  brand?: EmailBrandTokens | null;
  organization?: Organization | null;
  brandId?: string | null;
}): Promise<EmailBrandTokens> {
  if (input.brand) {
    return input.brand;
  }

  const brandId = input.brandId?.trim() || input.organization?.brandId?.trim() || null;
  if (!brandId) {
    return DEFAULT_EMAIL_BRAND;
  }

  try {
    const { createBrandResellerRepositoryFromEnv } = await import("@hhousing/data-access");
    const repository = createBrandResellerRepositoryFromEnv(process.env);
    const brand = await repository.getBrandById(brandId);
    if (!brand) {
      return DEFAULT_EMAIL_BRAND;
    }
    return emailBrandFromDomainBrand(brand);
  } catch {
    return DEFAULT_EMAIL_BRAND;
  }
}

export function formatResendFromAddress(fromEmail: string, fromName: string): string {
  const safeName = fromName.replace(/[\r\n<>]/g, "").trim() || DEFAULT_EMAIL_BRAND.fromName;
  return `${safeName} <${fromEmail}>`;
}

export function buildBrandedEmailSubjects(displayName: string): {
  tenantInvitation: string;
  leaseDraft: string;
  teamInvitation: string;
  ownerInvitation: string;
  resellerCustomerInvitation: string;
} {
  const name = displayName.trim() || DEFAULT_EMAIL_BRAND.displayName;
  return {
    tenantInvitation: `Votre accès locataire ${name}`,
    leaseDraft: `Votre bail ${name}`,
    teamInvitation: `Votre invitation équipe ${name}`,
    ownerInvitation: `Votre invitation owner ${name}`,
    resellerCustomerInvitation: `Activation de votre organisation ${name}`
  };
}
