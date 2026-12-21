import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  cookiesMock,
  getRequestBrandResolutionMock,
  isActiveResellerAdminMock,
  listMembershipsByUserIdMock,
  getOrganizationByIdMock
} = vi.hoisted(() => ({
  cookiesMock: vi.fn(),
  getRequestBrandResolutionMock: vi.fn(),
  isActiveResellerAdminMock: vi.fn(),
  listMembershipsByUserIdMock: vi.fn(),
  getOrganizationByIdMock: vi.fn()
}));

vi.mock("next/headers", () => ({
  cookies: cookiesMock
}));

vi.mock("../brand/resolve-request-brand", () => ({
  getRequestBrandResolution: getRequestBrandResolutionMock
}));

vi.mock("@hhousing/data-access", () => ({
  createAuthRepositoryFromEnv: () => ({
    listMembershipsByUserId: listMembershipsByUserIdMock
  }),
  createBrandResellerRepositoryFromEnv: () => ({
    isActiveResellerAdmin: isActiveResellerAdminMock,
    getOrganizationSubscription: vi.fn()
  }),
  createOrganizationPropertyUnitRepositoryFromEnv: () => ({
    success: true,
    data: { getOrganizationById: getOrganizationByIdMock }
  })
}));

import { getWorkspaceCapabilitiesForUser } from "./workspace-capabilities";

describe("getWorkspaceCapabilitiesForUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getRequestBrandResolutionMock.mockResolvedValue({
      success: true,
      brand: { id: "brand_haraka" }
    });
    isActiveResellerAdminMock.mockResolvedValue(null);
    listMembershipsByUserIdMock.mockResolvedValue([{
      id: "mem-1",
      userId: "user-1",
      organizationId: "org-1",
      organizationName: "Org",
      role: "operator",
      status: "active",
      capabilities: { canOwnProperties: true },
      createdAtIso: "2026-01-01T00:00:00.000Z"
    }]);
    getOrganizationByIdMock.mockResolvedValue({
      id: "org-1",
      status: "active",
      brandId: "brand_haraka",
      resellerId: null
    });
  });

  it("ignores a forged reseller workspace cookie without a reseller assignment", async () => {
    cookiesMock.mockResolvedValue({
      get: (name: string) => name === "hh_workspace_mode" ? { value: "reseller" } : undefined
    });

    const capabilities = await getWorkspaceCapabilitiesForUser("user-1");
    expect(capabilities.canReseller).toBe(false);
    expect(capabilities.canOperator).toBe(true);
    expect(capabilities.mode).toBe("operator");
  });
});
