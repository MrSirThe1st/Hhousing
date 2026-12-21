import { beforeEach, describe, expect, it, vi } from "vitest";
import { Permission, TeamFunctionCode } from "@hhousing/api-contracts";

const { isAccountOwnerMock, listMemberFunctionsMock } = vi.hoisted(() => ({
  isAccountOwnerMock: vi.fn(),
  listMemberFunctionsMock: vi.fn()
}));

vi.mock("./operator-context", () => ({
  isAccountOwner: isAccountOwnerMock
}));

vi.mock("@hhousing/data-access", () => ({
  createTeamFunctionsRepositoryFromEnv: () => ({
    listMemberFunctions: listMemberFunctionsMock
  })
}));

vi.mock("./session", () => ({
  getServerAuthSession: vi.fn()
}));

import { resolveDashboardAccess } from "./dashboard-access";

const session = {
  userId: "user-1",
  role: "operator" as const,
  organizationId: "org-1",
  capabilities: { canOwnProperties: false },
  memberships: [{
    id: "mem-1",
    userId: "user-1",
    organizationId: "org-1",
    organizationName: "Org",
    role: "operator" as const,
    status: "active" as const,
    capabilities: { canOwnProperties: false },
    createdAtIso: "2026-01-01T00:00:00.000Z"
  }]
};

describe("resolveDashboardAccess", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isAccountOwnerMock.mockResolvedValue(false);
  });

  it("does not grant finance or SaaS write access to a leasing-only operator", async () => {
    listMemberFunctionsMock.mockResolvedValue([{
      id: "fn-1",
      organizationId: "org-1",
      functionCode: TeamFunctionCode.LEASING_AGENT,
      displayName: "Leasing",
      description: null,
      permissions: [Permission.VIEW_LEASE, Permission.MANAGE_TENANTS],
      createdAt: new Date("2026-01-01T00:00:00.000Z")
    }]);

    const access = await resolveDashboardAccess(session);
    expect(access.finances).toBe(false);
    expect(access.billingWritable).toBe(false);
    expect(access.operations).toBe(true);
  });

  it("does not show finance navigation without VIEW_PAYMENTS", async () => {
    listMemberFunctionsMock.mockResolvedValue([{
      id: "fn-1",
      organizationId: "org-1",
      functionCode: TeamFunctionCode.ACCOUNTANT,
      displayName: "Accountant",
      description: null,
      permissions: [Permission.RECORD_PAYMENT, Permission.VIEW_INCOME_REPORTS],
      createdAt: new Date("2026-01-01T00:00:00.000Z")
    }]);

    const access = await resolveDashboardAccess(session);
    expect(access.finances).toBe(false);
    expect(access.financesWritable).toBe(true);
  });

  it("grants SaaS write access only to the principal or MANAGE_ORG_BILLING", async () => {
    listMemberFunctionsMock.mockResolvedValue([{
      id: "fn-1",
      organizationId: "org-1",
      functionCode: TeamFunctionCode.ACCOUNTANT,
      displayName: "Accountant",
      description: null,
      permissions: [Permission.VIEW_PAYMENTS, Permission.VIEW_ORG_BILLING],
      createdAt: new Date("2026-01-01T00:00:00.000Z")
    }]);

    const access = await resolveDashboardAccess(session);
    expect(access.billing).toBe(true);
    expect(access.billingWritable).toBe(false);
  });
});
