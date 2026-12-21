import { beforeEach, describe, expect, it, vi } from "vitest";
import { Permission, TeamFunctionCode } from "@hhousing/api-contracts";

const { isAccountOwnerMock } = vi.hoisted(() => ({
  isAccountOwnerMock: vi.fn()
}));

vi.mock("../../lib/operator-context", () => ({
  isAccountOwner: isAccountOwnerMock
}));

vi.mock("../entitlements/require-module-entitlement", () => ({
  rejectIfModuleNotEntitled: vi.fn().mockResolvedValue(null)
}));

import { listPayments } from "./payment";
import { listInvoices } from "../invoices/invoice";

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

const leasingRepo = {
  listMemberFunctions: vi.fn().mockResolvedValue([{
    id: "fn-1",
    organizationId: "org-1",
    functionCode: TeamFunctionCode.LEASING_AGENT,
    displayName: "Leasing",
    description: null,
    permissions: [Permission.VIEW_LEASE, Permission.MANAGE_TENANTS],
    createdAt: new Date("2026-01-01T00:00:00.000Z")
  }])
};

describe("VIEW_PAYMENTS authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isAccountOwnerMock.mockResolvedValue(false);
  });

  it("denies payment listing for a leasing-only operator", async () => {
    const result = await listPayments(
      { session, organizationId: "org-1", leaseId: null, status: null },
      {
        repository: { listPayments: vi.fn() } as never,
        teamFunctionsRepository: leasingRepo
      }
    );

    expect(result.status).toBe(403);
  });

  it("denies invoice listing for a leasing-only operator", async () => {
    const result = await listInvoices(
      {
        session,
        organizationId: "org-1",
        leaseId: null,
        status: null,
        emailStatus: null,
        year: null
      },
      {
        repository: { listInvoices: vi.fn() } as never,
        teamFunctionsRepository: leasingRepo
      }
    );

    expect(result.status).toBe(403);
  });
});
