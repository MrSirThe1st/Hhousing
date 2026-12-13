import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  extractAuthSessionFromCookiesMock,
  createRepositoryFromEnvMock,
  parseJsonBodyMock,
  getScopedPortfolioDataMock,
  getUnitByIdMock,
  updateUnitMock,
  deleteUnitMock,
  requirePermissionMock
} = vi.hoisted(() => ({
  extractAuthSessionFromCookiesMock: vi.fn(),
  createRepositoryFromEnvMock: vi.fn(),
  parseJsonBodyMock: vi.fn(),
  getScopedPortfolioDataMock: vi.fn(),
  getUnitByIdMock: vi.fn(),
  updateUnitMock: vi.fn(),
  deleteUnitMock: vi.fn(),
  requirePermissionMock: vi.fn()
}));

vi.mock("../../../../auth/session-adapter", () => ({
  extractAuthSessionFromCookies: extractAuthSessionFromCookiesMock
}));

vi.mock("../../shared", async () => {
  const actual = await vi.importActual<typeof import("../../shared")>("../../shared");

  return {
    ...actual,
    createRepositoryFromEnv: createRepositoryFromEnvMock,
    createTeamFunctionsRepo: () => ({ listMemberFunctions: vi.fn() }),
    parseJsonBody: parseJsonBodyMock
  };
});

vi.mock("../../../../lib/operator-scope-portfolio", () => ({
  getScopedPortfolioData: getScopedPortfolioDataMock
}));

vi.mock("../../../../api/organizations/permissions", () => ({
  requirePermission: requirePermissionMock
}));

import { GET, PATCH } from "./route";

const operatorSession = {
  userId: "user-1",
  role: "landlord" as const,
  organizationId: "org-1",
  memberships: [{ id: "membership-1", organizationId: "org-1", role: "landlord" }]
};

describe("/api/units/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requirePermissionMock.mockResolvedValue({
      success: true,
      data: operatorSession
    });
    getScopedPortfolioDataMock.mockResolvedValue({
      currentScope: "managed",
      properties: [],
      propertyIds: new Set(["property-1"]),
      unitIds: new Set(["unit-1"]),
      leases: [],
      leaseIds: new Set(),
      tenantIds: new Set()
    });

    createRepositoryFromEnvMock.mockReturnValue({
      success: true,
      data: {
        getUnitById: getUnitByIdMock,
        updateUnit: updateUnitMock,
        deleteUnit: deleteUnitMock
      }
    });
  });

  it("rejects tenant-role access", async () => {
    extractAuthSessionFromCookiesMock.mockResolvedValue({
      userId: "user-1",
      role: "tenant",
      organizationId: "org-1",
      membershipId: "membership-1"
    });

    const response = await GET(new Request("http://localhost/api/units/unit-1"), {
      params: Promise.resolve({ id: "unit-1" })
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      success: false,
      code: "FORBIDDEN",
      error: "Tenants are not permitted to access the operator system"
    });
    expect(getUnitByIdMock).not.toHaveBeenCalled();
  });

  it("returns unit detail for operators", async () => {
    extractAuthSessionFromCookiesMock.mockResolvedValue(operatorSession);

    getUnitByIdMock.mockResolvedValue({
      id: "unit-1",
      propertyId: "property-1",
      unitNumber: "A1"
    });

    const response = await GET(new Request("http://localhost/api/units/unit-1"), {
      params: Promise.resolve({ id: "unit-1" })
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      data: {
        id: "unit-1",
        propertyId: "property-1",
        unitNumber: "A1"
      }
    });
    expect(getUnitByIdMock).toHaveBeenCalledWith("unit-1", "org-1");
  });

  it("returns 404 for cross-org unit id (NHO-42)", async () => {
    extractAuthSessionFromCookiesMock.mockResolvedValue({
      ...operatorSession,
      organizationId: "org_a",
      memberships: [{ id: "membership-1", organizationId: "org_a", role: "landlord" }]
    });

    getUnitByIdMock.mockResolvedValue(null);

    const response = await GET(new Request("http://localhost/api/units/unt_org_b"), {
      params: Promise.resolve({ id: "unt_org_b" })
    });

    expect(getUnitByIdMock).toHaveBeenCalledWith("unt_org_b", "org_a");
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      success: false,
      code: "NOT_FOUND"
    });
  });

  it("rejects invalid patch payload", async () => {
    extractAuthSessionFromCookiesMock.mockResolvedValue(operatorSession);

    parseJsonBodyMock.mockResolvedValue({
      propertyId: "property-1",
      unitNumber: "A1",
      monthlyRentAmount: 1200,
      currencyCode: "CDF",
      status: "paused"
    });

    const response = await PATCH(
      new Request("http://localhost/api/units/unit-1", {
        method: "PATCH",
        headers: { "content-type": "application/json" }
      }),
      { params: Promise.resolve({ id: "unit-1" }) }
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      success: false,
      code: "VALIDATION_ERROR",
      error: "status must be one of: vacant, occupied, inactive"
    });
    expect(updateUnitMock).not.toHaveBeenCalled();
  });
});
