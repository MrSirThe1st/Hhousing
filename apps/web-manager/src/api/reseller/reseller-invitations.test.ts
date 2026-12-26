import { describe, expect, it, vi } from "vitest";
import type { AuthSession, ResellerAdminAuthSession } from "@hhousing/api-contracts";
import type { BrandResellerRepository } from "@hhousing/data-access";
import type { ResellerCustomerInvitation } from "@hhousing/domain";
import {
  acceptResellerCustomerInvitationHandler,
  createInvitationHandler,
  generateResellerInvitationTokenForTests,
  hashResellerInvitationTokenForTests,
  validateResellerCustomerInvitation
} from "./reseller-invitations";

const resellerSession: ResellerAdminAuthSession = {
  userId: "11111111-1111-1111-1111-111111111111",
  role: "reseller_admin",
  organizationId: null,
  resellerId: "reseller_a",
  brandId: "brand_a",
  capabilities: { canOwnProperties: false },
  memberships: []
};

const baseInvitation: ResellerCustomerInvitation = {
  id: "inv_1",
  resellerId: "reseller_a",
  brandId: "brand_a",
  packageId: "pkg_1",
  organizationName: "Client Org",
  contactEmail: "admin@client.example",
  contactName: null,
  adminRole: "operator",
  expiresAtIso: new Date(Date.now() + 86400000).toISOString(),
  usedAtIso: null,
  revokedAtIso: null,
  status: "pending",
  organizationId: null,
  provisioningRequestId: null,
  createdByUserId: resellerSession.userId,
  createdAtIso: "2026-12-16T00:00:00.000Z",
  updatedAtIso: "2026-12-16T00:00:00.000Z"
};

function makeRepo(overrides: Partial<BrandResellerRepository> = {}): BrandResellerRepository {
  return {
    getBrandById: vi.fn().mockResolvedValue({
      id: "brand_a",
      displayName: "Brand A"
    }),
    getResellerById: vi.fn().mockResolvedValue({
      id: "reseller_a",
      status: "active",
      customerRegistrationMode: "both"
    }),
    getResellerAdminAssignment: vi.fn().mockResolvedValue({
      userId: resellerSession.userId,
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
    getPackageWithEntitlements: vi.fn().mockResolvedValue({
      package: { id: "pkg_1", resellerId: "reseller_a", status: "active" },
      entitlements: []
    }),
    createResellerCustomerInvitation: vi.fn().mockImplementation(async (input) => ({
      invitation: {
        ...baseInvitation,
        id: input.id,
        organizationName: input.organizationName,
        contactEmail: input.contactEmail
      },
      rawToken: "raw_token_value"
    })),
    getResellerCustomerInvitationByTokenHash: vi.fn(),
    listResellerCustomerInvitations: vi.fn(),
    revokeResellerCustomerInvitation: vi.fn(),
    acceptResellerCustomerInvitation: vi.fn(),
    ...overrides
  } as unknown as BrandResellerRepository;
}

describe("reseller customer invitations", () => {
  it("createInvitation rejects the internal official_core package", async () => {
    const repo = makeRepo({
      getPackageWithEntitlements: vi.fn().mockResolvedValue({
        package: { id: "pkg_official", resellerId: "reseller_a", status: "active", code: "official_core" },
        entitlements: []
      })
    });

    const result = await createInvitationHandler(
      resellerSession,
      {
        packageId: "pkg_official",
        organizationName: "Org",
        contactEmail: "a@b.co",
        adminRole: "operator"
      },
      {
        brandResellerRepository: repo,
        requestBrandId: "brand_a",
        inviteLinkBaseUrl: "http://localhost:3000/activate",
        createPlatformAuditLog: vi.fn()
      }
    );

    expect(result.status).toBe(404);
    expect(repo.createResellerCustomerInvitation).not.toHaveBeenCalled();
  });

  it("createInvitation validates package ownership", async () => {
    const repo = makeRepo({
      getPackageWithEntitlements: vi.fn().mockResolvedValue(null)
    });

    const result = await createInvitationHandler(
      resellerSession,
      {
        packageId: "pkg_bad",
        organizationName: "Org",
        contactEmail: "a@b.co",
        adminRole: "operator"
      },
      {
        brandResellerRepository: repo,
        requestBrandId: "brand_a",
        inviteLinkBaseUrl: "http://localhost:3000/activate",
        createPlatformAuditLog: vi.fn()
      }
    );

    expect(result.status).toBe(404);
  });

  it("createInvitation rejects public-only registration policy", async () => {
    const repo = makeRepo({
      getResellerById: vi.fn().mockResolvedValue({
        id: "reseller_a",
        status: "active",
        customerRegistrationMode: "public"
      })
    });

    const result = await createInvitationHandler(
      resellerSession,
      {
        packageId: "pkg_1",
        organizationName: "Org",
        contactEmail: "a@b.co",
        adminRole: "operator"
      },
      {
        brandResellerRepository: repo,
        requestBrandId: "brand_a",
        inviteLinkBaseUrl: "http://localhost:3000/activate",
        createPlatformAuditLog: vi.fn()
      }
    );

    expect(result.status).toBe(403);
    expect(repo.createResellerCustomerInvitation).not.toHaveBeenCalled();
  });

  it("validate rejects brand mismatch", async () => {
    const token = generateResellerInvitationTokenForTests();
    const repo = makeRepo({
      getResellerCustomerInvitationByTokenHash: vi.fn().mockResolvedValue(baseInvitation)
    });

    const result = await validateResellerCustomerInvitation(token, {
      brandResellerRepository: repo,
      requestBrandId: "brand_other"
    });

    expect(result.status).toBe(403);
  });

  it("accept rejects second use with not found", async () => {
    const token = generateResellerInvitationTokenForTests();
    const tokenHash = hashResellerInvitationTokenForTests(token);
    const repo = makeRepo({
      getResellerCustomerInvitationByTokenHash: vi.fn().mockResolvedValue(baseInvitation),
      acceptResellerCustomerInvitation: vi
        .fn()
        .mockRejectedValue(new Error("RESELLER_CUSTOMER_INVITATION_NOT_PENDING"))
    });

    const session: AuthSession = {
      userId: "user_accept",
      role: "operator",
      organizationId: "org_existing",
      capabilities: { canOwnProperties: false },
      memberships: []
    };

    const result = await acceptResellerCustomerInvitationHandler(
      { token },
      session,
      {
        brandResellerRepository: repo,
        requestBrandId: "brand_a",
        userId: "user_accept",
        userEmail: "admin@client.example"
      }
    );

    expect(result.status).toBe(404);
    expect(repo.acceptResellerCustomerInvitation).toHaveBeenCalledWith(
      expect.objectContaining({ tokenHash })
    );
  });

  it("accept rejects when session email is missing", async () => {
    const token = generateResellerInvitationTokenForTests();
    const repo = makeRepo({
      getResellerCustomerInvitationByTokenHash: vi.fn().mockResolvedValue(baseInvitation)
    });

    const session: AuthSession = {
      userId: "user_accept",
      role: "operator",
      organizationId: "org_existing",
      capabilities: { canOwnProperties: false },
      memberships: []
    };

    const result = await acceptResellerCustomerInvitationHandler(
      { token },
      session,
      {
        brandResellerRepository: repo,
        requestBrandId: "brand_a",
        userId: "user_accept",
        userEmail: null
      }
    );

    expect(result.status).toBe(403);
    expect(repo.acceptResellerCustomerInvitation).not.toHaveBeenCalled();
  });

  it("accept rejects mismatched session email", async () => {
    const token = generateResellerInvitationTokenForTests();
    const repo = makeRepo({
      getResellerCustomerInvitationByTokenHash: vi.fn().mockResolvedValue(baseInvitation)
    });

    const session: AuthSession = {
      userId: "user_accept",
      role: "operator",
      organizationId: "org_existing",
      capabilities: { canOwnProperties: false },
      memberships: []
    };

    const result = await acceptResellerCustomerInvitationHandler(
      { token },
      session,
      {
        brandResellerRepository: repo,
        requestBrandId: "brand_a",
        userId: "user_accept",
        userEmail: "other@example.com"
      }
    );

    expect(result.status).toBe(403);
    expect(repo.acceptResellerCustomerInvitation).not.toHaveBeenCalled();
  });

  it("create returns rawToken when email send fails", async () => {
    const repo = makeRepo();
    const result = await createInvitationHandler(
      resellerSession,
      {
        packageId: "pkg_1",
        organizationName: "Org",
        contactEmail: "admin@client.example",
        adminRole: "operator"
      },
      {
        brandResellerRepository: repo,
        requestBrandId: "brand_a",
        inviteLinkBaseUrl: "http://localhost:3000/activate",
        sendInvitationEmail: vi.fn().mockRejectedValue(new Error("resend down")),
        createPlatformAuditLog: vi.fn()
      }
    );

    expect(result.status).toBe(201);
    if (result.body.success) {
      expect(result.body.data.rawToken).toBe("raw_token_value");
      expect(result.body.data.activationLink).toContain("token=");
    }
  });
});