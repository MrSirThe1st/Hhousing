import { describe, expect, it } from "vitest";
import {
  buildBrandedEmailSubjects,
  DEFAULT_EMAIL_BRAND,
  emailBrandFromDomainBrand,
  formatResendFromAddress
} from "./email-brand";
import type { Brand } from "@hhousing/domain";

function brand(overrides: Partial<Brand> = {}): Brand {
  return {
    id: "brand_orbit_synthetic",
    slug: "orbit-synthetic",
    displayName: "Orbit (Synthetic)",
    primaryColor: "#0F766E",
    logoUrl: null,
    logoDarkUrl: null,
    faviconUrl: null,
    supportEmail: "support-orbit-synthetic@example.invalid",
    tawkPropertyId: null,
    tawkWidgetId: null,
    resendFromName: "Orbit Synthetic",
    resendFromEmail: null,
    appBaseUrl: null,
    primaryResellerId: null,
    status: "active",
    createdAtIso: "2026-01-01T00:00:00.000Z",
    updatedAtIso: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

describe("email brand tokens", () => {
  it("maps domain brand to from-name and display name", () => {
    const tokens = emailBrandFromDomainBrand(brand());
    expect(tokens.displayName).toBe("Orbit (Synthetic)");
    expect(tokens.fromName).toBe("Orbit Synthetic");
    expect(tokens.primaryColor).toBe("#0F766E");
  });

  it("falls back fromName to displayName when resendFromName empty", () => {
    const tokens = emailBrandFromDomainBrand(brand({ resendFromName: "  " }));
    expect(tokens.fromName).toBe("Orbit (Synthetic)");
  });

  it("builds French subjects without hardcoded Haraka", () => {
    const subjects = buildBrandedEmailSubjects("Orbit (Synthetic)");
    expect(subjects.tenantInvitation).toBe("Votre accès locataire Orbit (Synthetic)");
    expect(subjects.teamInvitation).toBe("Votre invitation équipe Orbit (Synthetic)");
    expect(subjects.ownerInvitation).toBe("Votre invitation owner Orbit (Synthetic)");
    expect(subjects.leaseDraft).toBe("Votre bail Orbit (Synthetic)");
    expect(JSON.stringify(subjects)).not.toContain("Haraka Property");
  });

  it("formats Resend From header", () => {
    expect(formatResendFromAddress("noreply@example.com", "Orbit Synthetic")).toBe(
      "Orbit Synthetic <noreply@example.com>"
    );
    expect(formatResendFromAddress("noreply@example.com", "Bad\nName <x>")).toBe(
      "BadName x <noreply@example.com>"
    );
  });

  it("preserves the configured display name when there is no brand override", () => {
    expect(formatResendFromAddress('  "Orbit, Inc." < sender@example.com >  ')).toBe(
      '"Orbit, Inc." <sender@example.com>'
    );
    expect(formatResendFromAddress(" sender@example.com ")).toBe("Haraka Property <sender@example.com>");
  });

  it("exposes Haraka interim defaults", () => {
    expect(DEFAULT_EMAIL_BRAND.displayName).toBe("Haraka Property");
  });
});
