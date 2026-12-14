import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  listOrganizationsWithActiveRecurringChargesMock,
  generateMonthlyChargesWithLedgerMock
} = vi.hoisted(() => ({
  listOrganizationsWithActiveRecurringChargesMock: vi.fn(),
  generateMonthlyChargesWithLedgerMock: vi.fn()
}));

vi.mock("@hhousing/data-access", async () => {
  const actual = await vi.importActual<typeof import("@hhousing/data-access")>(
    "@hhousing/data-access"
  );
  return {
    ...actual,
    createPaymentRepositoryFromEnv: () => ({
      listOrganizationsWithActiveRecurringCharges: listOrganizationsWithActiveRecurringChargesMock
    })
  };
});

vi.mock("../../../../../api/finance/finance-write-transaction", () => ({
  generateMonthlyChargesWithLedger: generateMonthlyChargesWithLedgerMock
}));

vi.mock("../../../shared", async () => {
  const actual = await vi.importActual<typeof import("../../../shared")>("../../../shared");
  return {
    ...actual,
    createId: (prefix: string) => `${prefix}_test`
  };
});

import { GET } from "./route";

function makePayment(overrides: Record<string, unknown> = {}) {
  return {
    id: "pay-1",
    organizationId: "org-1",
    leaseId: "lease-1",
    tenantId: "tenant-1",
    amount: 500,
    currencyCode: "USD",
    dueDate: "2026-04-01",
    paidDate: null,
    status: "pending",
    note: "Loyer",
    paymentKind: "rent",
    billingFrequency: "monthly",
    sourceLeaseChargeTemplateId: null,
    isInitialCharge: false,
    chargePeriod: "2026-04",
    paymentMethod: null,
    createdAtIso: "2026-04-01T00:00:00.000Z",
    ...overrides
  };
}

function createAuthorizedRequest(): Request {
  return new Request("http://localhost/api/internal/payments/generate-recurring", {
    headers: { authorization: "Bearer test-cron-secret" }
  });
}

describe("/api/internal/payments/generate-recurring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-09T10:00:00.000Z"));
    process.env.CRON_SECRET = "test-cron-secret";
    listOrganizationsWithActiveRecurringChargesMock.mockResolvedValue(["org-1", "org-2"]);
    generateMonthlyChargesWithLedgerMock.mockImplementation(
      async (input: { organizationId: string }) => {
        if (input.organizationId === "org-1") {
          return {
            count: 2,
            payments: [
              makePayment({ id: "pay-a", organizationId: "org-1" }),
              makePayment({ id: "pay-b", organizationId: "org-1" })
            ]
          };
        }

        return {
          count: 1,
          payments: [makePayment({ id: "pay-c", organizationId: "org-2" })]
        };
      }
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("rejects requests without the cron secret", async () => {
    const response = await GET(new Request("http://localhost/api/internal/payments/generate-recurring"));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      success: false,
      error: "Unauthorized"
    });
  });

  it("runs generation for all organizations on scheduled GET", async () => {
    const response = await GET(createAuthorizedRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      data: {
        period: "2026-04",
        processedOrganizations: 2,
        totalGenerated: 3,
        organizations: [
          { organizationId: "org-1", generated: 2 },
          { organizationId: "org-2", generated: 1 }
        ],
        failures: []
      }
    });
    expect(listOrganizationsWithActiveRecurringChargesMock).toHaveBeenCalledTimes(1);
    expect(generateMonthlyChargesWithLedgerMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ organizationId: "org-1", period: "2026-04" })
    );
    expect(generateMonthlyChargesWithLedgerMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ organizationId: "org-2", period: "2026-04" })
    );
  });

  it("uses the May 2026 period when run on May 3", async () => {
    vi.setSystemTime(new Date("2026-05-03T10:00:00.000Z"));

    const response = await GET(createAuthorizedRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      data: {
        period: "2026-05",
        processedOrganizations: 2,
        totalGenerated: 3,
        organizations: [
          { organizationId: "org-1", generated: 2 },
          { organizationId: "org-2", generated: 1 }
        ],
        failures: []
      }
    });
    expect(generateMonthlyChargesWithLedgerMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ organizationId: "org-1", period: "2026-05" })
    );
  });

  it("uses the July 2026 period when run on July 5", async () => {
    vi.setSystemTime(new Date("2026-07-05T10:00:00.000Z"));

    const response = await GET(createAuthorizedRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      data: {
        period: "2026-07",
        processedOrganizations: 2,
        totalGenerated: 3,
        organizations: [
          { organizationId: "org-1", generated: 2 },
          { organizationId: "org-2", generated: 1 }
        ],
        failures: []
      }
    });
    expect(generateMonthlyChargesWithLedgerMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ organizationId: "org-1", period: "2026-07" })
    );
  });
});
