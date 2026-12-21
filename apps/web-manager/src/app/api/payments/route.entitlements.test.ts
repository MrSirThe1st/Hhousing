import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  extractAuthSessionFromCookiesMock,
  rejectIfApiPathModuleNotEntitledMock,
  listPaymentsMock
} = vi.hoisted(() => ({
  extractAuthSessionFromCookiesMock: vi.fn(),
  rejectIfApiPathModuleNotEntitledMock: vi.fn(),
  listPaymentsMock: vi.fn()
}));

vi.mock("../../../auth/session-adapter", () => ({
  extractAuthSessionFromCookies: extractAuthSessionFromCookiesMock
}));

vi.mock("../../../api/entitlements/require-module-entitlement", () => ({
  rejectIfApiPathModuleNotEntitled: rejectIfApiPathModuleNotEntitledMock
}));

vi.mock("../../../api", async () => {
  const actual = await vi.importActual<typeof import("../../../api")>("../../../api");
  return {
    ...actual,
    listPayments: listPaymentsMock,
    createPayment: vi.fn()
  };
});

vi.mock("../shared", async () => {
  const actual = await vi.importActual<typeof import("../shared")>("../shared");
  return {
    ...actual,
    createTeamFunctionsRepo: () => ({
      listMemberFunctions: vi.fn().mockResolvedValue([])
    }),
    createPaymentRepo: () => ({}),
    createFinanceLedgerRepo: () => ({})
  };
});

vi.mock("../../../lib/operator-scope-portfolio", () => ({
  getScopedPortfolioData: vi.fn().mockResolvedValue({
    leaseIds: new Set(),
    propertyIds: new Set(),
    unitIds: new Set(),
    properties: [],
    leases: []
  }),
  filterPaymentsByScope: (_payments: unknown) => _payments
}));

import { GET } from "./route";

describe("GET /api/payments commercial entitlement (NHO-14)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    extractAuthSessionFromCookiesMock.mockResolvedValue({
      userId: "user-1",
      role: "operator",
      organizationId: "org-reseller",
      memberships: [
        {
          id: "m-1",
          organizationId: "org-reseller",
          role: "operator"
        }
      ]
    });
  });

  it("returns FEATURE_DISABLED when billing module is not entitled", async () => {
    rejectIfApiPathModuleNotEntitledMock.mockResolvedValue({
      success: false,
      code: "FEATURE_DISABLED",
      error: "Module not entitled: billing"
    });

    const response = await GET(
      new Request("http://localhost/api/payments")
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toMatchObject({
      success: false,
      code: "FEATURE_DISABLED"
    });
    expect(rejectIfApiPathModuleNotEntitledMock).toHaveBeenCalledWith(
      "org-reseller",
      "/api/payments"
    );
    expect(listPaymentsMock).not.toHaveBeenCalled();
  });

  it("continues when entitlement allows", async () => {
    rejectIfApiPathModuleNotEntitledMock.mockResolvedValue(null);
    listPaymentsMock.mockResolvedValue({
      status: 200,
      body: { success: true, data: { payments: [] } }
    });

    const response = await GET(
      new Request("http://localhost/api/payments")
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(listPaymentsMock).toHaveBeenCalled();
  });
});
