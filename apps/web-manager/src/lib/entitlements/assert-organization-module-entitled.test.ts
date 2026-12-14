import { describe, expect, it, vi } from "vitest";
import type { Organization, OrganizationSubscription } from "@hhousing/domain";
import { assertOrganizationModuleEntitled } from "./assert-organization-module-entitled";
import { resolveCoreModuleForApiPath } from "./core-module-coverage";

function harakaOrg(id = "org-haraka"): Organization {
  return {
    id,
    name: "Haraka Org",
    platformExperience: "entreprise",
    logoUrl: null,
    contactEmail: null,
    contactPhone: null,
    contactWhatsapp: null,
    websiteUrl: null,
    address: null,
    emailSignature: null,
    status: "active",
    createdAtIso: "2026-12-14T00:00:00.000Z",
    brandId: "brand_haraka",
    resellerId: null
  };
}

function resellerOrg(id = "org-reseller"): Organization {
  return {
    ...harakaOrg(id),
    name: "Reseller Org",
    brandId: "brand_orbit_synthetic",
    resellerId: "reseller_nhood_synthetic"
  };
}

function subscription(
  overrides: Partial<OrganizationSubscription> = {}
): OrganizationSubscription {
  return {
    id: "sub_1",
    organizationId: "org-reseller",
    packageId: "pkg_1",
    status: "active",
    startsAtIso: "2026-12-14T00:00:00.000Z",
    endsAtIso: null,
    updatedAtIso: "2026-12-14T00:00:00.000Z",
    updatedByUserId: null,
    createdAtIso: "2026-12-14T00:00:00.000Z",
    ...overrides
  };
}

describe("assertOrganizationModuleEntitled", () => {
  it("allows all Core modules for Haraka-direct orgs", async () => {
    const result = await assertOrganizationModuleEntitled("org-haraka", "billing", {
      getOrganizationById: vi.fn().mockResolvedValue(harakaOrg()),
      getOrganizationSubscription: vi.fn(),
      getPackageWithEntitlements: vi.fn()
    });
    expect(result.success).toBe(true);
  });

  it("denies when module entitlement is disabled", async () => {
    const result = await assertOrganizationModuleEntitled("org-reseller", "billing", {
      getOrganizationById: vi.fn().mockResolvedValue(resellerOrg()),
      getOrganizationSubscription: vi.fn().mockResolvedValue(subscription()),
      getPackageWithEntitlements: vi.fn().mockResolvedValue({
        package: {
          id: "pkg_1",
          resellerId: "reseller_nhood_synthetic",
          code: "core",
          name: "Core",
          description: null,
          status: "active",
          createdAtIso: "2026-12-14T00:00:00.000Z",
          updatedAtIso: "2026-12-14T00:00:00.000Z"
        },
        entitlements: [
          { packageId: "pkg_1", moduleKey: "portfolio", enabled: true },
          { packageId: "pkg_1", moduleKey: "billing", enabled: false }
        ]
      })
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.code).toBe("FEATURE_DISABLED");
    }
  });

  it("allows past_due soft access when module enabled", async () => {
    const result = await assertOrganizationModuleEntitled("org-reseller", "portfolio", {
      getOrganizationById: vi.fn().mockResolvedValue(resellerOrg()),
      getOrganizationSubscription: vi
        .fn()
        .mockResolvedValue(subscription({ status: "past_due" })),
      getPackageWithEntitlements: vi.fn().mockResolvedValue({
        package: {
          id: "pkg_1",
          resellerId: "reseller_nhood_synthetic",
          code: "core",
          name: "Core",
          description: null,
          status: "active",
          createdAtIso: "2026-12-14T00:00:00.000Z",
          updatedAtIso: "2026-12-14T00:00:00.000Z"
        },
        entitlements: [{ packageId: "pkg_1", moduleKey: "portfolio", enabled: true }]
      })
    });
    expect(result.success).toBe(true);
  });

  it("denies suspended commercial subscription for operator modules", async () => {
    const result = await assertOrganizationModuleEntitled("org-reseller", "portfolio", {
      getOrganizationById: vi.fn().mockResolvedValue(resellerOrg()),
      getOrganizationSubscription: vi
        .fn()
        .mockResolvedValue(subscription({ status: "suspended" })),
      getPackageWithEntitlements: vi.fn()
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.code).toBe("FEATURE_DISABLED");
    }
  });
});

describe("resolveCoreModuleForApiPath", () => {
  it("maps operator API prefixes to Core modules", () => {
    expect(resolveCoreModuleForApiPath("/api/properties")).toBe("portfolio");
    expect(resolveCoreModuleForApiPath("/api/payments/pay_1")).toBe("billing");
    expect(resolveCoreModuleForApiPath("/api/tasks")).toBe("tasks_comms");
    expect(resolveCoreModuleForApiPath("/api/session")).toBeNull();
    expect(resolveCoreModuleForApiPath("/api/billing")).toBeNull();
  });
});
