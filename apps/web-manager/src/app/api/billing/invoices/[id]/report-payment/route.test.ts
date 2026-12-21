import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  extractAuthSessionFromCookiesMock,
  resolveDashboardAccessMock,
  isOfficialOrganizationBillingExcludedMock,
  getInvoiceByIdMock,
  reportInvoicePaymentMock
} = vi.hoisted(() => ({
  extractAuthSessionFromCookiesMock: vi.fn(),
  resolveDashboardAccessMock: vi.fn(),
  isOfficialOrganizationBillingExcludedMock: vi.fn(),
  getInvoiceByIdMock: vi.fn(),
  reportInvoicePaymentMock: vi.fn()
}));

vi.mock("../../../../../../auth/session-adapter", () => ({
  extractAuthSessionFromCookies: extractAuthSessionFromCookiesMock
}));

vi.mock("../../../../../../lib/dashboard-access", () => ({
  resolveDashboardAccess: resolveDashboardAccessMock
}));

vi.mock("../../../../../../lib/official-org-billing", () => ({
  isOfficialOrganizationBillingExcluded: isOfficialOrganizationBillingExcludedMock
}));

vi.mock("@hhousing/data-access", () => ({
  createPlatformBillingRepositoryFromEnv: () => ({
    getInvoiceById: getInvoiceByIdMock,
    reportInvoicePayment: reportInvoicePaymentMock
  })
}));

import { POST } from "./route";

describe("POST /api/billing/invoices/[id]/report-payment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    extractAuthSessionFromCookiesMock.mockResolvedValue({
      userId: "user-1",
      role: "operator",
      organizationId: "org-1",
      memberships: [{ id: "mem-1", organizationId: "org-1", role: "operator" }]
    });
    isOfficialOrganizationBillingExcludedMock.mockResolvedValue(false);
  });

  it("denies SaaS payment reporting without billingWritable", async () => {
    resolveDashboardAccessMock.mockResolvedValue({
      billing: true,
      billingWritable: false
    });

    const response = await POST(
      new Request("http://localhost/api/billing/invoices/inv-1/report-payment", {
        method: "POST",
        body: JSON.stringify({ paymentMethod: "orange" })
      }),
      { params: Promise.resolve({ id: "inv-1" }) }
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toMatch(/billing write/i);
    expect(reportInvoicePaymentMock).not.toHaveBeenCalled();
  });

  it("allows SaaS payment reporting when billingWritable is true", async () => {
    resolveDashboardAccessMock.mockResolvedValue({
      billing: true,
      billingWritable: true
    });
    getInvoiceByIdMock.mockResolvedValue({
      id: "inv-1",
      organizationId: "org-1",
      status: "issued"
    });
    reportInvoicePaymentMock.mockResolvedValue({ id: "inv-1", status: "payment_reported" });

    const response = await POST(
      new Request("http://localhost/api/billing/invoices/inv-1/report-payment", {
        method: "POST",
        body: JSON.stringify({ paymentMethod: "orange" })
      }),
      { params: Promise.resolve({ id: "inv-1" }) }
    );

    expect(response.status).toBe(200);
    expect(reportInvoicePaymentMock).toHaveBeenCalled();
  });
});
