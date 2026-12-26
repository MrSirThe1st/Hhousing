import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const deps = vi.hoisted(() => ({
  permission: vi.fn(),
  scoped: vi.fn(),
  draft: vi.fn()
}));
vi.mock("../../../../auth/session-adapter", () => ({ extractAuthSessionFromCookies: async () => ({}) }));
vi.mock("../../../../api/shared", () => ({
  requireOperatorSession: () => ({ success: true, data: { organizationId: "org_1" } }),
  mapErrorCodeToHttpStatus: () => 400
}));
vi.mock("../../../../api/entitlements/require-module-entitlement", () => ({ rejectIfApiPathModuleNotEntitled: async () => null }));
vi.mock("../../../../api/organizations/permissions", () => ({ requirePermission: deps.permission }));
vi.mock("../../../../lib/operator-scope-portfolio", () => ({ getScopedPortfolioData: deps.scoped }));
vi.mock("../../../../api/invoices/invoice", () => ({ loadPeriodInvoiceDraft: deps.draft }));
vi.mock("../../shared", () => ({
  createTeamFunctionsRepo: () => ({}),
  createTenantLeaseRepo: () => ({}),
  jsonResponse: (status: number, data: unknown) => Response.json(data, { status })
}));

describe("invoice draft preview", () => {
  const lease = { id: "lease_1", organizationId: "org_1" };
  const request = (period = "2026-12") =>
    new Request(`https://example.test/api/invoices/preview?leaseId=lease_1&period=${period}`);

  beforeEach(() => {
    vi.resetAllMocks();
    deps.permission.mockResolvedValue({ success: true });
    deps.scoped.mockResolvedValue({ leases: [lease] });
    deps.draft.mockResolvedValue({
      success: true,
      data: { totalAmount: 150, currencyCode: "USD", dueDate: "2026-12-04", lines: [] }
    });
  });

  it("returns the same draft amount, currency and due date used by issuance", async () => {
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true, data: { totalAmount: 150, currencyCode: "USD", dueDate: "2026-12-04" }
    });
    expect(deps.draft).toHaveBeenCalledWith(lease, "2026-12", {});
  });

  it("does not load a draft when access is denied", async () => {
    deps.permission.mockResolvedValue({ success: false });
    expect((await GET(request())).status).toBe(403);
    expect(deps.draft).not.toHaveBeenCalled();
  });

  it("rejects leases outside the operator’s portfolio and invalid dates", async () => {
    deps.scoped.mockResolvedValue({ leases: [] });
    expect((await GET(request())).status).toBe(404);
    expect((await GET(request("2026-13"))).status).toBe(400);
    expect(deps.draft).not.toHaveBeenCalled();
  });
});
