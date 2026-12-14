import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  listOrganizationsWithPendingPaymentsMock,
  updateOverduePaymentsMock
} = vi.hoisted(() => ({
  listOrganizationsWithPendingPaymentsMock: vi.fn(),
  updateOverduePaymentsMock: vi.fn()
}));

vi.mock("@hhousing/data-access", async () => {
  const actual = await vi.importActual<typeof import("@hhousing/data-access")>(
    "@hhousing/data-access"
  );
  return {
    ...actual,
    createPaymentRepositoryFromEnv: () => ({
      listOrganizationsWithPendingPayments: listOrganizationsWithPendingPaymentsMock,
      updateOverduePayments: updateOverduePaymentsMock
    })
  };
});

import { GET, POST } from "./route";

function createAuthorizedRequest(method = "GET"): Request {
  return new Request("http://localhost/api/internal/payments/update-overdue", {
    method,
    headers: { authorization: "Bearer test-cron-secret" }
  });
}

describe("/api/internal/payments/update-overdue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = "test-cron-secret";
    listOrganizationsWithPendingPaymentsMock.mockResolvedValue(["org-1", "org-2"]);
    updateOverduePaymentsMock.mockImplementation(async (organizationId: string) =>
      organizationId === "org-1" ? 3 : 1
    );
  });

  afterEach(() => {
    delete process.env.CRON_SECRET;
  });

  it("rejects requests without the cron secret", async () => {
    const response = await GET(
      new Request("http://localhost/api/internal/payments/update-overdue")
    );
    expect(response.status).toBe(401);
  });

  it("updates overdue payments for orgs with pending on GET", async () => {
    const response = await GET(createAuthorizedRequest());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      data: {
        processedOrganizations: 2,
        totalUpdated: 4,
        organizations: [
          { organizationId: "org-1", updated: 3 },
          { organizationId: "org-2", updated: 1 }
        ],
        failures: []
      }
    });
    expect(updateOverduePaymentsMock).toHaveBeenCalledTimes(2);
  });

  it("supports POST with the same auth", async () => {
    const response = await POST(createAuthorizedRequest("POST"));
    expect(response.status).toBe(200);
    expect(listOrganizationsWithPendingPaymentsMock).toHaveBeenCalledTimes(1);
  });
});
