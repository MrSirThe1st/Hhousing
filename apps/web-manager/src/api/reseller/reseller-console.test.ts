import { describe, expect, it, vi } from "vitest";
import type { AuthSession, ResellerAdminAuthSession } from "@hhousing/api-contracts";
import type { BrandResellerRepository } from "@hhousing/data-access";
import {
  getResellerCustomer,
  getResellerReport,
  patchResellerPackage,
  patchResellerSettings,
  revokeResellerStaff
} from "./reseller-console";

const resellerA: ResellerAdminAuthSession = {
  userId: "11111111-1111-1111-1111-111111111111",
  role: "reseller_admin",
  organizationId: null,
  resellerId: "reseller_a",
  brandId: "brand_a",
  capabilities: { canOwnProperties: false },
  memberships: []
};

const operator: AuthSession = {
  userId: "33333333-3333-3333-3333-333333333333",
  role: "operator",
  organizationId: "org-1",
  capabilities: { canOwnProperties: false },
  memberships: []
};

function assignment(overrides: Record<string, unknown> = {}) {
  return {
    userId: resellerA.userId,
    resellerId: resellerA.resellerId,
    brandId: resellerA.brandId,
    email: "a@example.test",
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
    createdAtIso: "2026-12-14T00:00:00.000Z",
    ...overrides
  };
}

function makeRepo(overrides: Partial<BrandResellerRepository> = {}): BrandResellerRepository {
  return {
    getResellerAdminAssignment: vi.fn().mockResolvedValue(assignment()),
    getResellerCustomerDetail: vi.fn().mockResolvedValue(null),
    getResellerCommercialReport: vi.fn(),
    updateResellerProfile: vi.fn(),
    getResellerById: vi.fn(),
    setResellerDefaultPackage: vi.fn(),
    revokeResellerAdmin: vi.fn(),
    ...overrides
  } as unknown as BrandResellerRepository;
}

describe("reseller console isolation", () => {
  it("denies operators from customer detail", async () => {
    const result = await getResellerCustomer(operator, "org_1", {
      brandResellerRepository: makeRepo(),
      requestBrandId: "brand_a"
    });
    expect(result.status).toBe(403);
  });

  it("returns 404 for a customer outside the reseller scope", async () => {
    const result = await getResellerCustomer(resellerA, "org_other", {
      brandResellerRepository: makeRepo(),
      requestBrandId: "brand_a"
    });
    expect(result.status).toBe(404);
  });

  it("denies reports without the reports permission", async () => {
    const result = await getResellerReport(resellerA, {
      brandResellerRepository: makeRepo({
        getResellerAdminAssignment: vi.fn().mockResolvedValue(
          assignment({
            isPrincipal: false,
            permissions: {
              commercial: true,
              customers: true,
              packages: true,
              reports: false,
              settings: false,
              admins: false
            }
          })
        )
      }),
      requestBrandId: "brand_a"
    });
    expect(result.status).toBe(403);
  });

  it("protects the principal and last administrator on revoke", async () => {
    const repo = makeRepo({
      revokeResellerAdmin: vi.fn().mockRejectedValue(new Error("RESELLER_PRINCIPAL_PROTECTED"))
    });
    const result = await revokeResellerStaff(resellerA, "principal-user", {
      brandResellerRepository: repo,
      requestBrandId: "brand_a"
    });
    expect(result.status).toBe(409);
  });

  it("prevents a non-principal administrator from escalating their own permissions", async () => {
    const { patchResellerStaffPermissions } = await import("./reseller-console");
    const result = await patchResellerStaffPermissions(
      resellerA,
      resellerA.userId,
      {
        commercial: true,
        customers: true,
        packages: true,
        reports: true,
        settings: true,
        admins: true
      },
      {
        brandResellerRepository: makeRepo({
          getResellerAdminAssignment: vi.fn().mockResolvedValue(
            assignment({
              isPrincipal: false,
              permissions: {
                commercial: true,
                customers: false,
                packages: false,
                reports: false,
                settings: false,
                admins: true
              }
            })
          )
        }),
        requestBrandId: "brand_a"
      }
    );
    expect(result.status).toBe(403);
  });

  it("accepts a staff invitation for a newly authenticated user without a resolved workspace session", async () => {
    const { acceptResellerAdminInvitationHandler } = await import("./reseller-console");
    const assignmentResult = assignment({ isPrincipal: false });
    const result = await acceptResellerAdminInvitationHandler(
      "44444444-4444-4444-4444-444444444444",
      { token: "invite-token" },
      {
        brandResellerRepository: makeRepo({
          acceptResellerAdminInvitation: vi.fn().mockResolvedValue(assignmentResult)
        }),
        requestBrandId: "brand_a"
      }
    );
    expect(result.status).toBe(200);
  });

  it("rejects staff invitation acceptance for a suspended user", async () => {
    const { acceptResellerAdminInvitationHandler } = await import("./reseller-console");
    const result = await acceptResellerAdminInvitationHandler(
      "44444444-4444-4444-4444-444444444444",
      { token: "invite-token" },
      {
        brandResellerRepository: makeRepo(),
        requestBrandId: "brand_a",
        isUserSuspended: vi.fn().mockResolvedValue(true)
      }
    );
    expect(result.status).toBe(403);
  });

  it("rejects staff invitation acceptance without authentication", async () => {
    const { acceptResellerAdminInvitationHandler } = await import("./reseller-console");
    const result = await acceptResellerAdminInvitationHandler(null, { token: "invite-token" }, {
      brandResellerRepository: makeRepo(),
      requestBrandId: "brand_a"
    });
    expect(result.status).toBe(401);
  });

  it("returns only commercial customer identity fields", async () => {
    const result = await getResellerCustomer(resellerA, "org_1", {
      brandResellerRepository: makeRepo({
        getResellerCustomerDetail: vi.fn().mockResolvedValue({
          organization: {
            id: "org_1",
            name: "Client SA",
            status: "active",
            address: "1 Avenue",
            city: "Kinshasa",
            country: "CD",
            contactEmail: "ops@example.test",
            contactPhone: null
          },
          packageId: "pkg_1",
          packageCode: "core_pilot",
          packageName: "Core Pilot",
          subscriptionStatus: "active",
          subscriptionStartsAtIso: "2026-12-20T00:00:00.000Z",
          subscriptionEndsAtIso: null,
          subscriptionUpdatedAtIso: "2026-12-20T00:00:00.000Z",
          propertyCount: 1,
          unitCount: 5,
          principalUserId: "user_1",
          principalEmail: "admin@example.test",
          commercialContactEmail: "contact@example.test",
          commercialContactName: "Contact",
          registrationSource: "invite",
          registeredAtIso: "2026-12-20T00:00:00.000Z",
          activatedAtIso: "2026-12-20T00:00:00.000Z"
        })
      }),
      requestBrandId: "brand_a"
    });
    expect(result.status).toBe(200);
    if (!result.body.success) {
      throw new Error("expected customer detail");
    }
    expect(result.body.data.organization).toEqual({
      id: "org_1",
      name: "Client SA",
      status: "active",
      address: "1 Avenue",
      city: "Kinshasa",
      country: "CD",
      contactEmail: "ops@example.test",
      contactPhone: null
    });
    expect(result.body.data.organization).not.toHaveProperty("vatNumber");
    expect(result.body.data.organization).not.toHaveProperty("emailSignature");
    expect(result.body.data.organization).not.toHaveProperty("reportingCurrency");
  });

  it("persists reseller settings for an authorized administrator", async () => {
    const updated = {
      id: "reseller_a",
      displayName: "Partenaire",
      customerRegistrationMode: "both"
    };
    const repo = makeRepo({
      updateResellerProfile: vi.fn().mockResolvedValue(updated),
      getResellerById: vi.fn().mockResolvedValue(updated)
    });
    const result = await patchResellerSettings(
      resellerA,
      { displayName: "Partenaire", customerRegistrationMode: "both" },
      { brandResellerRepository: repo, requestBrandId: "brand_a" }
    );
    expect(result.status).toBe(200);
    expect(repo.updateResellerProfile).toHaveBeenCalled();
  });

  it("hides another reseller package behind 404", async () => {
    const result = await patchResellerPackage(
      resellerA,
      "pkg_other",
      { name: "Stolen" },
      {
        brandResellerRepository: makeRepo({
          updatePackage: vi.fn().mockRejectedValue(new Error("PACKAGE_RESELLER_MISMATCH"))
        }),
        requestBrandId: "brand_a"
      }
    );
    expect(result.status).toBe(404);
  });
});
