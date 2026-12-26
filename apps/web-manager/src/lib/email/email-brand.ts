import type { Brand, Organization } from "@hhousing/domain";
import { z } from "zod";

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

const senderEmailSchema = z.string().email();

export function formatResendFromAddress(configuredSender: string, brandName?: string): string {
  if (/[\r\n]/.test(configuredSender)) throw new Error("RESEND_INVALID_FROM_ADDRESS");

  const sender = configuredSender.trim();
  const formatted = sender.match(/^([^<>]*)<\s*([^<>]+?)\s*>$/);
  // Older configurations can also contain "Display Name address@example.com".
  const legacy = formatted ? null : sender.match(/^([^@<>]+)\s+([^\s<>]+@[^\s<>]+)$/);
  const address = senderEmailSchema.safeParse(formatted?.[2] ?? legacy?.[2] ?? sender);
  if (!address.success) throw new Error("RESEND_INVALID_FROM_ADDRESS");

  const configuredName = formatted?.[1] ?? legacy?.[1] ?? "";
  const cleanName = (name: string) => name.replace(/[\u0000-\u001f\u007f<>]/g, "").trim();
  const displayName = cleanName(brandName ?? "") || cleanName(configuredName) || DEFAULT_EMAIL_BRAND.fromName;
  const quotedName = displayName.match(/^"(.*)"$/);
  const name = quotedName ? quotedName[1].replace(/\\(["\\])/g, "$1") : displayName;
  const safeName = /["\\(),:;@.\[\]]/.test(name) ? `"${name.replace(/["\\]/g, "\\$&")}"` : name;
  return `${safeName || DEFAULT_EMAIL_BRAND.fromName} <${address.data}>`;
}

export function buildBrandedEmailSubjects(displayName: string): {
  tenantInvitation: string;
  leaseDraft: string;
  teamInvitation: string;
  ownerInvitation: string;
  resellerCustomerInvitation: string;
  resellerAdminInvitation: string;
} {
  const name = displayName.trim() || DEFAULT_EMAIL_BRAND.displayName;
  return {
    tenantInvitation: `Votre accès locataire ${name}`,
    leaseDraft: `Votre bail ${name}`,
    teamInvitation: `Votre invitation équipe ${name}`,
    ownerInvitation: `Votre invitation owner ${name}`,
    resellerCustomerInvitation: `Activation de votre organisation ${name}`,
    resellerAdminInvitation: `Invitation administrateur ${name}`
  };
}
