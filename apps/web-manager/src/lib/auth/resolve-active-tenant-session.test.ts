import { describe, expect, it } from "vitest";
import {
  resolveActiveTenantSession,
  selectActiveTenantMembership,
  type ResolveActiveTenantSessionDeps
} from "./resolve-active-tenant-session";
import type { Organization, OrganizationMembership, Tenant } from "@hhousing/domain";

function membership(
  overrides: Partial<OrganizationMembership> & Pick<OrganizationMembership, "id" | "organizationId" | "role" | "status">
): OrganizationMembership {
  return {
    userId: "user-1",
    organizationName: "Org",
    capabilities: { canOwnProperties: false },
    createdAtIso: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

const tenant = {
  id: "ten-1",
  organizationId: "org-tenant",
  authUserId: "user-1",
  accountStatus: "active"
} as Tenant;

function organization(overrides: Partial<Organization> = {}): Organization {
  return {
    id: "org-tenant",
    name: "Tenant org",
    status: "active",
    brandId: "brand_haraka",
    resellerId: null,
    orgKind: "customer",
    platformExperience: "entreprise",
    ...overrides
  } as Organization;
}

function deps(overrides: Partial<ResolveActiveTenantSessionDeps> = {}): ResolveActiveTenantSessionDeps {
  return {
    isUserSuspended: async () => false,
    resolveRequestBrandId: async () => "brand_haraka",
    listMembershipsByUserId: async () => [
      membership({
        id: "mem-op",
        organizationId: "org-operator",
        role: "operator",
        status: "active",
        createdAtIso: "2026-06-01T00:00:00.000Z"
      }),
      membership({
        id: "mem-ten",
        organizationId: "org-tenant",
        role: "tenant",
        status: "active",
        createdAtIso: "2026-01-01T00:00:00.000Z"
      })
    ],
    getTenantByAuthUserIdAndOrganization: async (_userId, organizationId) =>
      organizationId === "org-tenant" ? tenant : null,
    getOrganizationById: async (organizationId) =>
      organizationId === "org-tenant" ? organization() : organization({ id: organizationId }),
    getCurrentLeaseByTenantAuthUserId: async () => ({ id: "lease-1" }),
    ...overrides
  };
}

describe("selectActiveTenantMembership", () => {
  it("keeps tenant access when a newer operator membership exists in another organization", () => {
    const selected = selectActiveTenantMembership(
      [
        membership({
          id: "mem-op",
          organizationId: "org-operator",
          role: "operator",
          status: "active",
          createdAtIso: "2026-06-01T00:00:00.000Z"
        }),
        membership({
          id: "mem-ten",
          organizationId: "org-tenant",
          role: "tenant",
          status: "active",
          createdAtIso: "2026-01-01T00:00:00.000Z"
        })
      ],
      tenant
    );

    expect(selected?.id).toBe("mem-ten");
  });

  it("ignores operator-only identities", () => {
    expect(
      selectActiveTenantMembership(
        [
          membership({
            id: "mem-op",
            organizationId: "org-operator",
            role: "operator",
            status: "active"
          })
        ],
        null
      )
    ).toBeNull();
  });

  it("does not select inactive tenant memberships unless deletion is pending", () => {
    const inactive = membership({
      id: "mem-ten",
      organizationId: "org-tenant",
      role: "tenant",
      status: "inactive"
    });

    expect(selectActiveTenantMembership([inactive], tenant)).toBeNull();
    expect(selectActiveTenantMembership([inactive], tenant, true)).toBeNull();
    expect(selectActiveTenantMembership([inactive], {
      ...tenant,
      accountStatus: "pending_deletion",
      deletionRequestedAtIso: new Date().toISOString()
    }, true)?.id).toBe("mem-ten");
  });

  it("does not fall back to a different tenant organization", () => {
    expect(
      selectActiveTenantMembership(
        [
          membership({
            id: "mem-other",
            organizationId: "org-other",
            role: "tenant",
            status: "active"
          })
        ],
        tenant
      )
    ).toBeNull();
  });
});

describe("resolveActiveTenantSession", () => {
  const request = new Request("https://www.harakaproperty.com/api/mobile/lease");

  it("limits a pending account to recovery during the grace period", async () => {
    const pending: Tenant = {
      ...tenant,
      accountStatus: "pending_deletion",
      deletionRequestedAtIso: new Date().toISOString()
    };
    const input = {
      request,
      userId: "user-1",
      deps: deps({
        listMembershipsByUserId: async () => [membership({
          id: "mem-ten", organizationId: "org-tenant", role: "tenant", status: "inactive"
        })],
        getTenantByAuthUserIdAndOrganization: async () => pending
      })
    };
    expect((await resolveActiveTenantSession(input)).success).toBe(false);
    const recovery = { ...input, allowPendingDeletion: true };
    expect((await resolveActiveTenantSession(recovery)).success).toBe(true);
    pending.deletionRequestedAtIso = new Date(Date.now() - 31 * 86_400_000).toISOString();
    expect((await resolveActiveTenantSession(recovery)).success).toBe(false);
    pending.accountStatus = "active";
    expect((await resolveActiveTenantSession(recovery)).success).toBe(false);
  });

  it("keeps tenant access when a newer operator membership exists", async () => {
    const result = await resolveActiveTenantSession({
      userId: "user-1",
      request,
      deps: deps()
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.role).toBe("tenant");
      expect(result.data.organizationId).toBe("org-tenant");
    }
  });

  it("denies a suspended organization", async () => {
    const result = await resolveActiveTenantSession({
      userId: "user-1",
      request,
      deps: deps({
        getOrganizationById: async () => organization({ status: "suspended" })
      })
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toMatch(/organization is not available/i);
    }
  });

  it("denies a tenant whose organization brand does not match the request host", async () => {
    const result = await resolveActiveTenantSession({
      userId: "user-1",
      request,
      deps: deps({
        getOrganizationById: async () => organization({ brandId: "brand_orbit_synthetic" })
      })
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toMatch(/current brand/i);
    }
  });

  it("denies a suspended user", async () => {
    const result = await resolveActiveTenantSession({
      userId: "user-1",
      request,
      deps: deps({
        isUserSuspended: async () => true
      })
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toMatch(/suspended/i);
    }
  });

  it("fails closed when the request host cannot be resolved", async () => {
    const result = await resolveActiveTenantSession({
      userId: "user-1",
      request,
      deps: deps({
        resolveRequestBrandId: async () => null
      })
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toMatch(/allowlisted/i);
    }
  });

  it("denies operator-only identities", async () => {
    const result = await resolveActiveTenantSession({
      userId: "user-1",
      request,
      deps: deps({
        listMembershipsByUserId: async () => [
          membership({
            id: "mem-op",
            organizationId: "org-operator",
            role: "operator",
            status: "active"
          })
        ]
      })
    });

    expect(result.success).toBe(false);
  });

  it("uses the preferred tenant organization from phone or OTP login", async () => {
    const otherTenant = {
      ...tenant,
      id: "ten-2",
      organizationId: "org-other"
    } as Tenant;

    const result = await resolveActiveTenantSession({
      userId: "user-1",
      request,
      preferredOrganizationId: "org-other",
      deps: deps({
        listMembershipsByUserId: async () => [
          membership({
            id: "mem-ten",
            organizationId: "org-tenant",
            role: "tenant",
            status: "active"
          }),
          membership({
            id: "mem-other",
            organizationId: "org-other",
            role: "tenant",
            status: "active"
          })
        ],
        getTenantByAuthUserIdAndOrganization: async (_userId, organizationId) =>
          organizationId === "org-other" ? otherTenant : tenant,
        getOrganizationById: async (organizationId) => organization({ id: organizationId })
      })
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.organizationId).toBe("org-other");
    }
  });
});
