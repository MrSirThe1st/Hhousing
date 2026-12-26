import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthSession } from "@hhousing/api-contracts";

vi.mock("../../lib/operator-context", () => ({
  isAccountOwner: vi.fn().mockResolvedValue(true)
}));

vi.mock("../../lib/operator-scope-portfolio", () => ({
  getScopedPortfolioData: vi.fn().mockResolvedValue({
    leaseIds: new Set(["lease_1"]),
    properties: [],
    propertyIds: new Set(),
    ownerIds: new Set(),
    unitIds: new Set(),
    leases: [],
    tenantIds: new Set()
  })
}));

vi.mock("../../lib/receipts/load-receipts", () => ({
  loadReceiptCatalog: vi.fn().mockResolvedValue({ paymentReceipts: [], quittances: [] }),
  loadReceiptById: vi.fn().mockResolvedValue(null)
}));

import { listReceipts } from "./receipt";

const session: AuthSession = {
  userId: "user_1",
  role: "operator",
  organizationId: "org_1",
  capabilities: { canOwnProperties: true },
  memberships: [
    {
      id: "mem_1",
      userId: "user_1",
      organizationId: "org_1",
      organizationName: "Org 1",
      role: "operator",
      status: "active",
      capabilities: { canOwnProperties: true },
      createdAtIso: "2026-01-01T00:00:00.000Z"
    }
  ]
};

describe("listReceipts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects unauthenticated access", async () => {
    const result = await listReceipts(null, {
      paymentRepository: {} as never,
      invoiceRepository: {} as never,
      leaseRepository: {} as never,
      teamFunctionsRepository: { listMemberFunctions: vi.fn() }
    });
    expect(result.status).toBe(401);
  });

  it("rejects tenants", async () => {
    const result = await listReceipts(
      { ...session, role: "tenant" },
      {
        paymentRepository: {} as never,
        invoiceRepository: {} as never,
        leaseRepository: {} as never,
        teamFunctionsRepository: { listMemberFunctions: vi.fn() }
      }
    );
    expect(result.status).toBe(403);
  });

  it("lists receipts for an authorized operator", async () => {
    const result = await listReceipts(session, {
      paymentRepository: {} as never,
      invoiceRepository: {} as never,
      leaseRepository: {} as never,
      teamFunctionsRepository: { listMemberFunctions: vi.fn().mockResolvedValue([]) }
    });
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });
});
