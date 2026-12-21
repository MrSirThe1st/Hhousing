import { beforeEach, describe, expect, it, vi } from "vitest";
import { Permission, TeamFunctionCode } from "@hhousing/api-contracts";

const {
  requireDashboardSectionAccessMock,
  listMemberFunctionsMock,
  redirectMock,
  isAccountOwnerMock
} = vi.hoisted(() => ({
  requireDashboardSectionAccessMock: vi.fn(),
  listMemberFunctionsMock: vi.fn(),
  redirectMock: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
  isAccountOwnerMock: vi.fn()
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock
}));

vi.mock("./dashboard-access", () => ({
  requireDashboardSectionAccess: requireDashboardSectionAccessMock
}));

vi.mock("../app/api/shared", () => ({
  createTeamFunctionsRepo: () => ({
    listMemberFunctions: listMemberFunctionsMock
  })
}));

vi.mock("./operator-context", () => ({
  isAccountOwner: isAccountOwnerMock
}));

vi.mock("../api/entitlements/require-module-entitlement", () => ({
  rejectIfModuleNotEntitled: vi.fn().mockResolvedValue(null)
}));

import { requireFinancePageAccess } from "./require-finance-page-access";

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

describe("requireFinancePageAccess", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isAccountOwnerMock.mockResolvedValue(false);
    requireDashboardSectionAccessMock.mockResolvedValue({
      session,
      access: { finances: true }
    });
  });

  it("redirects a leasing-only operator without VIEW_PAYMENTS", async () => {
    listMemberFunctionsMock.mockResolvedValue([{
      id: "fn-1",
      organizationId: "org-1",
      functionCode: TeamFunctionCode.LEASING_AGENT,
      displayName: "Leasing",
      description: null,
      permissions: [Permission.VIEW_LEASE],
      createdAt: new Date("2026-01-01T00:00:00.000Z")
    }]);

    await expect(requireFinancePageAccess()).rejects.toThrow("REDIRECT:/dashboard");
  });
});
