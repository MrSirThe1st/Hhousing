/**
 * NHO-43 — reseller isolation suite (extends NHO-42; does not replace it).
 *
 * Detailed handler cases live in:
 * - api/reseller/reseller-admin.test.ts
 * - api/reseller/reseller-invitations.test.ts (Phase 4B)
 * - lib/entitlements/assert-organization-module-entitled.test.ts
 * - lib/brand/select-brand-membership.test.ts
 * - lib/brand/resolve-request-brand.test.ts
 * - lib/brand/registration-policy.test.ts
 * - api/documents/document-file.test.ts (poisoned path)
 *
 * This hub documents the Phase 4 / 4B security matrix and pins critical invariants.
 */
import { describe, expect, it, vi } from "vitest";
import type { AuthSession, ResellerAdminAuthSession } from "@hhousing/api-contracts";
import type { BrandResellerRepository } from "@hhousing/data-access";
import {
  getResellerMe,
  listResellerCustomers,
  patchResellerCustomerSubscription,
  patchResellerPackageEntitlements
} from "../reseller/reseller-admin";
import { revokeInvitationHandler } from "../reseller/reseller-invitations";
import { fulfillProvisioningRequestHandler } from "../admin/provisioning";
import { requirePlatformAdminSession, requireResellerAdminSession } from "../shared";
import { canTransitionSubscriptionStatus } from "@hhousing/domain";

const resellerP: ResellerAdminAuthSession = {
  userId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  role: "reseller_admin",
  organizationId: null,
  resellerId: "reseller_p",
  brandId: "brand_p",
  capabilities: { canOwnProperties: false },
  memberships: []
};

const resellerQ: ResellerAdminAuthSession = {
  ...resellerP,
  userId: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
  resellerId: "reseller_q",
  brandId: "brand_q"
};

const platformAdmin: AuthSession = {
  userId: "cccccccc-cccc-cccc-cccc-cccccccccccc",
  role: "platform_admin",
  organizationId: null,
  capabilities: { canOwnProperties: false },
  memberships: []
};

const operatorA: AuthSession = {
  userId: "dddddddd-dddd-dddd-dddd-dddddddddddd",
  role: "operator",
  organizationId: "org_p1",
  capabilities: { canOwnProperties: true },
  memberships: [
    {
      id: "mem_p1",
      userId: "dddddddd-dddd-dddd-dddd-dddddddddddd",
      organizationId: "org_p1",
      organizationName: "P1",
      role: "operator",
      status: "active",
      capabilities: { canOwnProperties: true },
      createdAtIso: "2026-12-14T00:00:00.000Z"
    }
  ]
};

function makeRepo(overrides: Partial<BrandResellerRepository> = {}): BrandResellerRepository {
  return {
    getBrandById: vi.fn(),
    getBrandByHostname: vi.fn(),
    getBrandHostByHostname: vi.fn(),
    listBrandHosts: vi.fn(),
    resolveResellerAttribution: vi.fn(),
    getResellerById: vi.fn(),
    getDefaultPackageForReseller: vi.fn(),
    isActiveResellerAdmin: vi.fn(),
    grantResellerAdmin: vi.fn(),
    getResellerAdminAssignment: vi.fn().mockImplementation(async (userId: string, resellerId: string) => ({
      userId,
      resellerId,
      brandId: resellerId === "reseller_q" ? "brand_q" : "brand_p",
      email: "admin@example.test",
      status: "active",
      isPrincipal: true,
      permissions: {
        commercial: true,
        customers: true,
        packages: true,
        reports: true,
        settings: true,
        admins: true
      },
      createdAtIso: "2026-12-14T00:00:00.000Z"
    })),
    getOrganizationById: vi.fn(),
    listPackagesForReseller: vi.fn().mockResolvedValue([]),
    getPackageWithEntitlements: vi.fn(),
    createPackage: vi.fn(),
    updatePackageEntitlements: vi.fn(),
    getOrganizationSubscription: vi.fn(),
    updateSubscriptionStatus: vi.fn(),
    createProvisioningRequest: vi.fn(),
    getProvisioningRequestById: vi.fn(),
    listProvisioningRequests: vi.fn().mockResolvedValue([]),
    fulfillProvisioningRequest: vi.fn(),
    createResellerCustomerInvitation: vi.fn(),
    getResellerCustomerInvitationByTokenHash: vi.fn(),
    listResellerCustomerInvitations: vi.fn().mockResolvedValue([]),
    revokeResellerCustomerInvitation: vi.fn(),
    acceptResellerCustomerInvitation: vi.fn(),
    createPublicResellerOrganization: vi.fn(),
    listResellerCommercialUsage: vi.fn().mockResolvedValue({
      resellerId: "reseller_p",
      organizationCount: 1,
      propertyCount: 2,
      unitCount: 5,
      rows: [
        {
          organizationId: "org_p1",
          organizationName: "P1",
          organizationStatus: "active",
          packageId: "pkg_p",
          packageCode: "core_pilot",
          packageName: "Core Pilot",
          subscriptionStatus: "active",
          propertyCount: 2,
          unitCount: 5
        }
      ]
    }),
    ...overrides
  } as BrandResellerRepository;
}

describe("NHO-43 reseller isolation hub", () => {
  it("R8: operator cannot use reseller APIs", async () => {
    const result = await getResellerMe(operatorA, {
      brandResellerRepository: makeRepo()
    });
    expect(result.status).toBe(403);
  });

  it("R9: reseller_admin is rejected by requirePlatformAdminSession", () => {
    const result = requirePlatformAdminSession(resellerP);
    expect(result.success).toBe(false);
  });

  it("R9b: platform_admin is rejected by requireResellerAdminSession", () => {
    const result = requireResellerAdminSession(platformAdmin);
    expect(result.success).toBe(false);
  });

  it("R1/R7: customer usage query is scoped to session resellerId", async () => {
    const listResellerCommercialUsage = vi.fn().mockResolvedValue({
      resellerId: "reseller_q",
      organizationCount: 0,
      propertyCount: 0,
      unitCount: 0,
      rows: []
    });
    await listResellerCustomers(resellerQ, {
      brandResellerRepository: makeRepo({ listResellerCommercialUsage }),
      requestBrandId: "brand_q"
    });
    expect(listResellerCommercialUsage).toHaveBeenCalledWith("reseller_q");
  });

  it("R2: cross-reseller subscription patch returns 404", async () => {
    const result = await patchResellerCustomerSubscription(
      resellerP,
      "org_q1",
      { status: "suspended" },
      {
        brandResellerRepository: makeRepo({
          getOrganizationById: vi.fn().mockResolvedValue({
            id: "org_q1",
            name: "Q1",
            platformExperience: "entreprise",
            status: "active",
            createdAtIso: "2026-12-14T00:00:00.000Z",
            brandId: "brand_q",
            resellerId: "reseller_q"
          })
        }),
        requestBrandId: "brand_p"
      }
    );
    expect(result.status).toBe(404);
  });

  it("R6: cross-reseller package entitlement write returns 404", async () => {
    const result = await patchResellerPackageEntitlements(
      resellerP,
      "pkg_q",
      { entitlements: [{ moduleKey: "portfolio", enabled: false }] },
      {
        brandResellerRepository: makeRepo({
          updatePackageEntitlements: vi
            .fn()
            .mockRejectedValue(new Error("PACKAGE_RESELLER_MISMATCH"))
        }),
        requestBrandId: "brand_p"
      }
    );
    expect(result.status).toBe(404);
  });

  it("R11: forged request brand id does not expand reseller scope", async () => {
    const result = await listResellerCustomers(resellerP, {
      brandResellerRepository: makeRepo(),
      requestBrandId: "brand_spoofed"
    });
    expect(result.status).toBe(403);
  });

  it("R5: fulfill provisioning requires platform_admin", async () => {
    const result = await fulfillProvisioningRequestHandler(
      resellerP,
      "req_1",
      { adminUserId: "dddddddd-dddd-dddd-dddd-dddddddddddd" },
      {
        brandResellerRepository: makeRepo(),
        createPlatformAuditLog: vi.fn()
      }
    );
    expect(result.status).toBe(403);
  });

  it("subscription transition: reseller cannot activate from pending_activation", () => {
    expect(
      canTransitionSubscriptionStatus({
        from: "pending_activation",
        to: "active",
        actor: "reseller_admin"
      })
    ).toBe(false);
    expect(
      canTransitionSubscriptionStatus({
        from: "pending_activation",
        to: "active",
        actor: "platform_admin"
      })
    ).toBe(true);
  });

  it("R12: cross-reseller invitation revoke returns 404", async () => {
    const result = await revokeInvitationHandler(
      resellerP,
      "inv_q",
      {
        brandResellerRepository: makeRepo({
          revokeResellerCustomerInvitation: vi
            .fn()
            .mockRejectedValue(new Error("RESELLER_CUSTOMER_INVITATION_NOT_FOUND"))
        }),
        requestBrandId: "brand_p"
      }
    );
    expect(result.status).toBe(404);
  });

  it("R13: operator cannot revoke reseller invitations", async () => {
    const result = await revokeInvitationHandler(operatorA, "inv_1", {
      brandResellerRepository: makeRepo(),
      requestBrandId: "brand_p"
    });
    expect(result.status).toBe(403);
  });
});
