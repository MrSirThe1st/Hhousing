import { describe, expect, it } from "vitest";
import type { Organization, OrganizationMembership, OrganizationSubscription } from "@hhousing/domain";
import { selectBrandScopedMembership } from "./select-brand-membership";

function membership(
  organizationId: string,
  role: OrganizationMembership["role"] = "property_manager"
): OrganizationMembership {
  return {
    id: `m_${organizationId}`,
    userId: "user_1",
    organizationId,
    organizationName: organizationId,
    role,
    status: "active",
    capabilities: { canOwnProperties: true },
    createdAtIso: "2026-12-14T00:00:00.000Z"
  };
}

function org(
  id: string,
  overrides: Partial<Organization> = {}
): Organization {
  return {
    id,
    name: id,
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
    resellerId: null,
    ...overrides
  };
}

function subscription(
  organizationId: string,
  status: OrganizationSubscription["status"]
): OrganizationSubscription {
  return {
    id: `sub_${organizationId}`,
    organizationId,
    packageId: "pkg_1",
    status,
    startsAtIso: "2026-12-14T00:00:00.000Z",
    endsAtIso: null,
    updatedAtIso: "2026-12-14T00:00:00.000Z",
    updatedByUserId: null,
    createdAtIso: "2026-12-14T00:00:00.000Z"
  };
}

describe("selectBrandScopedMembership", () => {
  it("filters memberships to request brand", () => {
    const result = selectBrandScopedMembership({
      memberships: [membership("org_h"), membership("org_o")],
      organizationsById: new Map([
        ["org_h", org("org_h", { brandId: "brand_haraka" })],
        ["org_o", org("org_o", { brandId: "brand_orbit_synthetic", resellerId: "reseller_1" })]
      ]),
      requestBrandId: "brand_haraka",
      selectedOrganizationId: null,
      subscriptionsByOrgId: new Map([
        ["org_o", subscription("org_o", "active")]
      ])
    });

    expect(result.usable.map((m) => m.organizationId)).toEqual(["org_h"]);
    expect(result.primary?.organizationId).toBe("org_h");
  });

  it("rejects forged selected cookie not in filtered memberships", () => {
    const result = selectBrandScopedMembership({
      memberships: [membership("org_a"), membership("org_b")],
      organizationsById: new Map([
        ["org_a", org("org_a")],
        ["org_b", org("org_b")]
      ]),
      requestBrandId: "brand_haraka",
      selectedOrganizationId: "org_forged",
      subscriptionsByOrgId: new Map()
    });

    expect(result.rejectedSelectedCookie).toBe(true);
    expect(result.primary?.organizationId).toBe("org_a");
  });

  it("honors valid selected cookie within brand", () => {
    const result = selectBrandScopedMembership({
      memberships: [membership("org_a"), membership("org_b")],
      organizationsById: new Map([
        ["org_a", org("org_a")],
        ["org_b", org("org_b")]
      ]),
      requestBrandId: "brand_haraka",
      selectedOrganizationId: "org_b",
      subscriptionsByOrgId: new Map()
    });

    expect(result.rejectedSelectedCookie).toBe(false);
    expect(result.primary?.organizationId).toBe("org_b");
  });

  it("excludes reseller orgs with suspended subscription", () => {
    const result = selectBrandScopedMembership({
      memberships: [membership("org_r")],
      organizationsById: new Map([
        [
          "org_r",
          org("org_r", {
            brandId: "brand_orbit_synthetic",
            resellerId: "reseller_1"
          })
        ]
      ]),
      requestBrandId: "brand_orbit_synthetic",
      selectedOrganizationId: null,
      subscriptionsByOrgId: new Map([
        ["org_r", subscription("org_r", "suspended")]
      ])
    });

    expect(result.usable).toEqual([]);
    expect(result.primary).toBeNull();
  });

  it("allows reseller past_due for operator session", () => {
    const result = selectBrandScopedMembership({
      memberships: [membership("org_r")],
      organizationsById: new Map([
        [
          "org_r",
          org("org_r", {
            brandId: "brand_orbit_synthetic",
            resellerId: "reseller_1"
          })
        ]
      ]),
      requestBrandId: "brand_orbit_synthetic",
      selectedOrganizationId: null,
      subscriptionsByOrgId: new Map([
        ["org_r", subscription("org_r", "past_due")]
      ])
    });

    expect(result.primary?.organizationId).toBe("org_r");
  });

  it("excludes reseller orgs with missing subscription (fail closed)", () => {
    const result = selectBrandScopedMembership({
      memberships: [membership("org_r")],
      organizationsById: new Map([
        [
          "org_r",
          org("org_r", {
            brandId: "brand_orbit_synthetic",
            resellerId: "reseller_1"
          })
        ]
      ]),
      requestBrandId: "brand_orbit_synthetic",
      selectedOrganizationId: null,
      subscriptionsByOrgId: new Map([["org_r", null]])
    });

    expect(result.usable).toEqual([]);
    expect(result.primary).toBeNull();
  });

  it("excludes suspended organizations", () => {
    const result = selectBrandScopedMembership({
      memberships: [membership("org_s")],
      organizationsById: new Map([
        ["org_s", org("org_s", { status: "suspended" })]
      ]),
      requestBrandId: "brand_haraka",
      selectedOrganizationId: null,
      subscriptionsByOrgId: new Map()
    });

    expect(result.usable).toEqual([]);
  });
});
