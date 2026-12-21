import { describe, expect, it, vi } from "vitest";

vi.mock("../../lib/operator-context", () => ({
  isAccountOwner: vi.fn().mockResolvedValue(true)
}));
import type { AuthSession } from "@hhousing/api-contracts";
import type { InvoiceRepository } from "@hhousing/data-access";
import type { TeamPermissionRepository } from "../organizations/permissions";
import { getArrearsAging } from "./arrears-aging";

function makeSession(): AuthSession {
  return {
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
}

describe("getArrearsAging", () => {
  it("returns 401 when session is null", async () => {
    const result = await getArrearsAging(
      { organizationId: null, asOfDate: null, session: null },
      {
        repository: {} as InvoiceRepository,
        teamFunctionsRepository: { listMemberFunctions: vi.fn() }
      }
    );
    expect(result.status).toBe(401);
  });

  it("returns buckets from open invoice remaining balances", async () => {
    const repository = {
      listOpenInvoiceArrears: vi.fn().mockResolvedValue([
        { dueDate: "2026-04-01", remainingAmount: 100, currencyCode: "USD" },
        { dueDate: "2026-02-01", remainingAmount: 250, currencyCode: "USD" }
      ])
    } as unknown as InvoiceRepository;

    const result = await getArrearsAging(
      { organizationId: null, asOfDate: "2026-04-15", session: makeSession() },
      {
        repository,
        teamFunctionsRepository: {
          listMemberFunctions: vi.fn().mockResolvedValue([])
        } as TeamPermissionRepository
      }
    );

    expect(result.status).toBe(200);
    if (!result.body.success) throw new Error("expected success");
    expect(result.body.data.totalInvoiceCount).toBe(2);
    expect(result.body.data.buckets.find((b) => b.key === "0_30")?.invoiceCount).toBe(1);
    expect(result.body.data.buckets.find((b) => b.key === "61_90")?.invoiceCount).toBe(1);
  });
});
