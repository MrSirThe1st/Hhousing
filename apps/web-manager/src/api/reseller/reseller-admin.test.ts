import { describe, expect, it, vi } from "vitest";
import type { AuthSession, ResellerAdminAuthSession } from "@hhousing/api-contracts";
import type { BrandResellerRepository } from "@hhousing/data-access";
import {
  createResellerPackage,
  createResellerProvisioningRequest,
  getResellerMe,
  listResellerCustomers,
  patchResellerCustomerSubscription,
  patchResellerPackageEntitlements
} from "./reseller-admin";
import { fulfillProvisioningRequestHandler } from "../admin/provisioning";

const resellerA: ResellerAdminAuthSession = {
  userId: "11111111-1111-1111-1111-111111111111",
  role: "reseller_admin",
  organizationId: null,
  resellerId: "reseller_a",
  brandId: "brand_a",
  capabilities: { canOwnProperties: false },
  memberships: []
};

const resellerB: ResellerAdminAuthSession = {
  ...resellerA,
  userId: "22222222-2222-2222-2222-222222222222",
  resellerId: "reseller_b",
  brandId: "brand_b"
};

const operatorSession: AuthSession = {
  userId: "33333333-3333-3333-3333-333333333333",
  role: "operator",
  organizationId: "org-1",
  capabilities: { canOwnProperties: false },
  memberships: [
    {
      id: "m-1",
      userId: "33333333-3333-3333-3333-333333333333",
      organizationId: "org-1",
      organizationName: "Org 1",
      role: "operator",
      status: "active",
      capabilities: { canOwnProperties: false },
      createdAtIso: "2026-12-14T00:00:00.000Z"
    }
  ]
};

function makeRepo(
  overrides: Partial<BrandResellerRepository> = {}
): BrandResellerRepository {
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
    getResellerAdminAssignment: vi.fn().mockResolvedValue({
      userId: "11111111-1111-1111-1111-111111111111",
      resellerId: "reseller_a",
      brandId: "brand_a",
      email: "admin@reseller-a.example",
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
    }),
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
      resellerId: "reseller_a",
      organizationCount: 0,
      propertyCount: 0,
      unitCount: 0,
      rows: []
    }),
    ...overrides
  } as BrandResellerRepository;
}

describe("reseller admin APIs — isolation and auth", () => {
  it("forbids operators from reseller APIs", async () => {
    const result = await getResellerMe(operatorSession, {
      brandResellerRepository: makeRepo()
    });
    expect(result.status).toBe(403);
    expect(result.body.success).toBe(false);
  });

  it("rejects brand spoofing when request brand mismatches session", async () => {
    const result = await listResellerCustomers(resellerA, {
      brandResellerRepository: makeRepo(),
      requestBrandId: "brand_other"
    });
    expect(result.status).toBe(403);
    expect(result.body.success).toBe(false);
  });

  it("returns 404 for cross-reseller package entitlement patch", async () => {
    const repo = makeRepo({
      getPackageWithEntitlements: vi.fn().mockResolvedValue({
        package: {
          id: "pkg_other",
          resellerId: "reseller_a",
          code: "starter",
          name: "Starter",
          description: null,
          status: "active",
          createdAtIso: "2026-12-14T00:00:00.000Z",
          updatedAtIso: "2026-12-14T00:00:00.000Z"
        },
        entitlements: []
      }),
      updatePackageEntitlements: vi.fn().mockRejectedValue(new Error("PACKAGE_RESELLER_MISMATCH"))
    });
    const result = await patchResellerPackageEntitlements(
      resellerA,
      "pkg_other",
      { entitlements: [{ moduleKey: "portfolio", enabled: true }] },
      { brandResellerRepository: repo, requestBrandId: "brand_a" }
    );
    expect(result.status).toBe(404);
  });

  it("returns 404 when patching subscription of another reseller's org", async () => {
    const repo = makeRepo({
      getOrganizationById: vi.fn().mockResolvedValue({
        id: "org_other",
        name: "Other",
        platformExperience: "entreprise",
        status: "active",
        createdAtIso: "2026-12-14T00:00:00.000Z",
        brandId: "brand_b",
        resellerId: "reseller_b"
      })
    });

    const result = await patchResellerCustomerSubscription(
      resellerA,
      "org_other",
      { status: "suspended" },
      { brandResellerRepository: repo, requestBrandId: "brand_a" }
    );
    expect(result.status).toBe(404);
    expect(repo.updateSubscriptionStatus).not.toHaveBeenCalled();
  });

  it("rejects illegal subscription status transition", async () => {
    const repo = makeRepo({
      getOrganizationById: vi.fn().mockResolvedValue({
        id: "org_a",
        name: "A",
        platformExperience: "entreprise",
        status: "active",
        createdAtIso: "2026-12-14T00:00:00.000Z",
        brandId: "brand_a",
        resellerId: "reseller_a"
      }),
      updateSubscriptionStatus: vi
        .fn()
        .mockRejectedValue(new Error("SUBSCRIPTION_STATUS_TRANSITION_DENIED"))
    });

    const result = await patchResellerCustomerSubscription(
      resellerA,
      "org_a",
      { status: "active" },
      { brandResellerRepository: repo, requestBrandId: "brand_a" }
    );
    expect(result.status).toBe(400);
    if (!result.body.success) {
      expect(result.body.error).toMatch(/transition/i);
    }
  });

  it("scopes customer list to session resellerId", async () => {
    const listResellerCommercialUsage = vi.fn().mockResolvedValue({
      resellerId: "reseller_b",
      organizationCount: 1,
      propertyCount: 2,
      unitCount: 3,
      rows: []
    });
    const result = await listResellerCustomers(resellerB, {
      brandResellerRepository: makeRepo({ listResellerCommercialUsage }),
      requestBrandId: "brand_b"
    });
    expect(result.status).toBe(200);
    expect(listResellerCommercialUsage).toHaveBeenCalledWith("reseller_b");
  });

  it("creates package under session reseller only", async () => {
    const createPackage = vi.fn().mockResolvedValue({
      package: {
        id: "pkg_new",
        resellerId: "reseller_a",
        code: "starter",
        name: "Starter",
        description: null,
        status: "active",
        createdAtIso: "2026-12-14T00:00:00.000Z",
        updatedAtIso: "2026-12-14T00:00:00.000Z"
      },
      entitlements: []
    });
    const result = await createResellerPackage(
      resellerA,
      { code: "starter", name: "Starter" },
      {
        brandResellerRepository: makeRepo({ createPackage }),
        requestBrandId: "brand_a",
        createId: () => "pkg_new"
      }
    );
    expect(result.status).toBe(201);
    expect(createPackage).toHaveBeenCalledWith(
      expect.objectContaining({ resellerId: "reseller_a", code: "starter" })
    );
  });

  it("creates provisioning request scoped to reseller", async () => {
    const createProvisioningRequest = vi.fn().mockResolvedValue({
      id: "prov_1",
      resellerId: "reseller_a",
      requestedByUserId: resellerA.userId,
      organizationName: "Client SA",
      packageId: "pkg_1",
      contactEmail: "a@example.invalid",
      contactName: null,
      adminRole: "operator",
      notes: null,
      status: "requested",
      organizationId: null,
      idempotencyKey: null,
      createdAtIso: "2026-12-14T00:00:00.000Z",
      updatedAtIso: "2026-12-14T00:00:00.000Z",
      activatedAtIso: null,
      activatedByUserId: null
    });

    const result = await createResellerProvisioningRequest(
      resellerA,
      {
        organizationName: "Client SA",
        packageId: "pkg_1",
        contactEmail: "a@example.invalid"
      },
      {
        brandResellerRepository: makeRepo({
          createProvisioningRequest,
          getPackageWithEntitlements: vi.fn().mockResolvedValue({
            package: {
              id: "pkg_1",
              resellerId: "reseller_a",
              code: "starter",
              name: "Starter",
              description: null,
              status: "active",
              createdAtIso: "2026-12-14T00:00:00.000Z",
              updatedAtIso: "2026-12-14T00:00:00.000Z"
            },
            entitlements: []
          })
        }),
        requestBrandId: "brand_a",
        createId: () => "prov_1"
      }
    );
    expect(result.status).toBe(201);
    expect(createProvisioningRequest).toHaveBeenCalledWith(
      expect.objectContaining({ resellerId: "reseller_a" })
    );
  });
});

describe("platform fulfill provisioning", () => {
  it("requires platform_admin", async () => {
    const result = await fulfillProvisioningRequestHandler(
      resellerA,
      "prov_1",
      { adminUserId: "11111111-1111-1111-1111-111111111111" },
      {
        brandResellerRepository: makeRepo(),
        createPlatformAuditLog: vi.fn()
      }
    );
    expect(result.status).toBe(403);
  });

  it("fulfills and writes platform audit log", async () => {
    const fulfillProvisioningRequest = vi.fn().mockResolvedValue({
      alreadyActivated: false,
      organization: {
        id: "org_new",
        name: "Client SA",
        platformExperience: "entreprise",
        status: "active",
        createdAtIso: "2026-12-14T00:00:00.000Z",
        brandId: "brand_a",
        resellerId: "reseller_a"
      },
      request: {
        id: "prov_1",
        resellerId: "reseller_a",
        requestedByUserId: resellerA.userId,
        organizationName: "Client SA",
        packageId: "pkg_1",
        contactEmail: "a@example.invalid",
        contactName: null,
        adminRole: "operator",
        notes: null,
        status: "activated",
        organizationId: "org_new",
        idempotencyKey: null,
        createdAtIso: "2026-12-14T00:00:00.000Z",
        updatedAtIso: "2026-12-14T00:00:00.000Z",
        activatedAtIso: "2026-12-14T00:00:00.000Z",
        activatedByUserId: "44444444-4444-4444-4444-444444444444"
      },
      subscription: {
        id: "sub_1",
        organizationId: "org_new",
        packageId: "pkg_1",
        status: "active",
        startsAtIso: "2026-12-14T00:00:00.000Z",
        endsAtIso: null,
        updatedAtIso: "2026-12-14T00:00:00.000Z",
        updatedByUserId: "44444444-4444-4444-4444-444444444444",
        createdAtIso: "2026-12-14T00:00:00.000Z"
      },
      membershipId: "mem_1"
    });
    const createPlatformAuditLog = vi.fn().mockResolvedValue({});

    const platformSession: AuthSession = {
      userId: "44444444-4444-4444-4444-444444444444",
      role: "platform_admin",
      organizationId: null,
      capabilities: { canOwnProperties: false },
      memberships: []
    };

    const result = await fulfillProvisioningRequestHandler(
      platformSession,
      "prov_1",
      { adminUserId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" },
      {
        brandResellerRepository: makeRepo({ fulfillProvisioningRequest }),
        createPlatformAuditLog,
        createId: () => "generated"
      }
    );

    expect(result.status).toBe(200);
    expect(fulfillProvisioningRequest).toHaveBeenCalled();
    expect(createPlatformAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        actionKey: "provisioning.fulfill",
        entityType: "provisioning_request",
        entityId: "prov_1"
      })
    );
  });
});
