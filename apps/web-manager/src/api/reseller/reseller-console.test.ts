import { describe, expect, it, vi } from "vitest";
import type { AuthSession, ResellerAdminAuthSession } from "@hhousing/api-contracts";
import type { BrandResellerRepository } from "@hhousing/data-access";
import {
  getResellerCustomer,
  getResellerReport,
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
});
