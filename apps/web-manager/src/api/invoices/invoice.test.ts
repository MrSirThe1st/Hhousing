import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../lib/operator-context", () => ({
  isAccountOwner: vi.fn().mockResolvedValue(true)
}));
import type { AuthSession } from "@hhousing/api-contracts";
import type { Invoice } from "@hhousing/domain";
import type { InvoiceRepository, TenantLeaseRepository } from "@hhousing/data-access";
import type { TeamPermissionRepository } from "../organizations/permissions";
import { getInvoiceDetail, issueInvoice, voidInvoice } from "./invoice";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "inv_test001",
    organizationId: "org_1",
    leaseId: "lease_1",
    tenantId: "ten_1",
    propertyId: "prop_1",
    unitId: "unit_1",
    invoiceYear: 2026,
    invoiceSequence: 1,
    invoiceNumber: "INV-2026-000001",
    invoiceType: "monthly",
    period: "2026-04",
    issueDate: "2026-04-01",
    dueDate: "2026-04-05",
    currencyCode: "EUR",
    totalAmount: 1200,
    amountPaid: 0,
    status: "issued",
    paidAt: null,
    emailStatus: "not_sent",
    emailSentCount: 0,
    lastEmailedAtIso: null,
    lastEmailError: null,
    voidReason: null,
    voidedAtIso: null,
    sourcePaymentId: null,
    createdAtIso: "2026-04-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeSession(): AuthSession {
  return {
    userId: "user_1",
    role: "operator",
    organizationId: "org_1",
    capabilities: {
      canOwnProperties: true,
    },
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
    ],
  };
}

function makeTeamFunctionsRepo(): TeamPermissionRepository {
  return {
    listMemberFunctions: vi.fn().mockResolvedValue([]),
  };
}

function makeRepo(overrides: Partial<InvoiceRepository> = {}): InvoiceRepository {
  return {
    listInvoices: vi.fn().mockResolvedValue([]),
    listLeaseCreditBalances: vi.fn().mockResolvedValue([]),
    listOpenInvoiceArrears: vi.fn().mockResolvedValue([]),
    getInvoiceById: vi.fn().mockResolvedValue(null),
    getInvoiceDetail: vi.fn().mockResolvedValue(null),
    voidInvoice: vi.fn().mockResolvedValue(null),
    syncInvoiceForPaidPayment: vi.fn(),
    allocatePaymentToInvoice: vi.fn(),
    reversePaymentApplication: vi.fn().mockResolvedValue({
      invoice: null,
      reversedAmount: 0,
      creditReducedAmount: 0
    }),
    issueInvoice: vi.fn(),
    findLegacyPeriodCharge: vi.fn().mockResolvedValue(null),
    markInvoiceEmailSent: vi.fn().mockResolvedValue(undefined),
    markInvoiceEmailFailed: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  } as unknown as InvoiceRepository;
}

function makeLease(overrides: Record<string, unknown> = {}) {
  return {
    id: "lease_1",
    organizationId: "org_1",
    unitId: "unit_1",
    tenantId: "ten_1",
    startDate: "2026-01-01",
    endDate: null,
    monthlyRentAmount: 1200,
    currencyCode: "USD",
    termType: "month_to_month" as const,
    fixedTermMonths: null,
    autoRenewToMonthly: true,
    paymentFrequency: "monthly" as const,
    paymentStartDate: "2026-01-01",
    dueDayOfMonth: 5,
    depositAmount: 1200,
    moveInMode: "standard" as const,
    depositSettledExternally: false,
    depositSettledNote: null,
    status: "active" as const,
    signedAt: "2026-01-01",
    signingMethod: "physical" as const,
    activatedAtIso: "2026-01-01T00:00:00.000Z",
    createdAtIso: "2026-01-01T00:00:00.000Z",
    tenantFullName: "Ada Lovelace",
    tenantEmail: "ada@example.com",
    ...overrides
  };
}

function makeLeaseRepo(
  overrides: Partial<TenantLeaseRepository> = {}
): TenantLeaseRepository {
  return {
    getLeaseById: vi.fn().mockResolvedValue(makeLease()),
    listLeaseChargeTemplates: vi.fn().mockResolvedValue([]),
    listLeaseEconomicTerms: vi.fn().mockResolvedValue([]),
    ...overrides
  } as unknown as TenantLeaseRepository;
}

// ---------------------------------------------------------------------------
// getInvoiceDetail
// ---------------------------------------------------------------------------

describe("getInvoiceDetail", () => {
  it("returns 401 when session is null", async () => {
    const result = await getInvoiceDetail(
      { invoiceId: "inv_test001", session: null },
      { repository: makeRepo(), teamFunctionsRepository: makeTeamFunctionsRepo() }
    );
    expect(result.status).toBe(401);
    expect(result.body.success).toBe(false);
  });

  it("returns 404 when invoice not found", async () => {
    const repo = makeRepo({ getInvoiceDetail: vi.fn().mockResolvedValue(null) });
    const result = await getInvoiceDetail(
      { invoiceId: "inv_missing", session: makeSession() },
      { repository: repo, teamFunctionsRepository: makeTeamFunctionsRepo() }
    );
    expect(result.status).toBe(404);
    expect(result.body.success).toBe(false);
  });

  it("returns 200 with invoice detail when found", async () => {
    const invoice = makeInvoice();
    const repo = makeRepo({
      getInvoiceDetail: vi.fn().mockResolvedValue({
        invoice,
        applications: [],
        creditBalance: null
      }),
    });

    const result = await getInvoiceDetail(
      { invoiceId: "inv_test001", session: makeSession() },
      { repository: repo, teamFunctionsRepository: makeTeamFunctionsRepo() }
    );

    expect(result.status).toBe(200);
    if (!result.body.success) throw new Error("Expected success");
    expect(result.body.data.invoice.id).toBe("inv_test001");
    expect(result.body.data.applications).toEqual([]);
  });

  it("returns creditBalance when present", async () => {
    const invoice = makeInvoice();
    const creditBalance = {
      id: "crd_1",
      organizationId: "org_1",
      leaseId: "lease_1",
      currencyCode: "EUR",
      creditAmount: 50,
      updatedAtIso: "2026-04-01T00:00:00.000Z",
    };
    const repo = makeRepo({
      getInvoiceDetail: vi.fn().mockResolvedValue({
        invoice,
        applications: [],
        creditBalance
      }),
    });

    const result = await getInvoiceDetail(
      { invoiceId: "inv_test001", session: makeSession() },
      { repository: repo, teamFunctionsRepository: makeTeamFunctionsRepo() }
    );

    expect(result.status).toBe(200);
    if (!result.body.success) throw new Error("Expected success");
    expect(result.body.data.creditBalance?.creditAmount).toBe(50);
  });
});

// ---------------------------------------------------------------------------
// voidInvoice
// ---------------------------------------------------------------------------

describe("voidInvoice", () => {
  it("returns 401 when session is null", async () => {
    const result = await voidInvoice(
      { invoiceId: "inv_test001", body: { action: "void", reason: "duplicate" }, session: null },
      { repository: makeRepo(), teamFunctionsRepository: makeTeamFunctionsRepo() }
    );
    expect(result.status).toBe(401);
  });

  it("returns 400 when action is wrong", async () => {
    const result = await voidInvoice(
      { invoiceId: "inv_test001", body: { action: "send", reason: "oops" }, session: makeSession() },
      { repository: makeRepo(), teamFunctionsRepository: makeTeamFunctionsRepo() }
    );
    expect(result.status).toBe(400);
  });

  it("returns 400 when reason is too short", async () => {
    const result = await voidInvoice(
      { invoiceId: "inv_test001", body: { action: "void", reason: "ab" }, session: makeSession() },
      { repository: makeRepo(), teamFunctionsRepository: makeTeamFunctionsRepo() }
    );
    expect(result.status).toBe(400);
  });

  it("returns 400 when reason is missing", async () => {
    const result = await voidInvoice(
      { invoiceId: "inv_test001", body: { action: "void" }, session: makeSession() },
      { repository: makeRepo(), teamFunctionsRepository: makeTeamFunctionsRepo() }
    );
    expect(result.status).toBe(400);
  });

  it("returns 404 when invoice not found", async () => {
    const repo = makeRepo({ voidInvoice: vi.fn().mockResolvedValue(null) });
    const result = await voidInvoice(
      { invoiceId: "inv_missing", body: { action: "void", reason: "duplicate entry" }, session: makeSession() },
      { repository: repo, teamFunctionsRepository: makeTeamFunctionsRepo() }
    );
    expect(result.status).toBe(404);
  });

  it("returns 200 with voided invoice and zero credit when no payments applied", async () => {
    const voided = makeInvoice({ status: "void", voidReason: "duplicate entry", voidedAtIso: "2026-04-16T10:00:00.000Z" });
    const repo = makeRepo({
      voidInvoice: vi.fn().mockResolvedValue({ invoice: voided, creditAdjustedAmount: 0 }),
    });

    const result = await voidInvoice(
      { invoiceId: "inv_test001", body: { action: "void", reason: "duplicate entry" }, session: makeSession() },
      { repository: repo, teamFunctionsRepository: makeTeamFunctionsRepo() }
    );

    expect(result.status).toBe(200);
    if (!result.body.success) throw new Error("Expected success");
    expect(result.body.data.invoice.status).toBe("void");
    expect(result.body.data.creditAdjustedAmount).toBe(0);
    expect(repo.voidInvoice).toHaveBeenCalledWith(
      "inv_test001",
      "org_1",
      "duplicate entry"
    );
  });

  it("returns 200 with credit amount when payments were applied", async () => {
    const voided = makeInvoice({
      status: "void",
      amountPaid: 600,
      voidReason: "billing error",
      voidedAtIso: "2026-04-16T10:00:00.000Z",
    });
    const repo = makeRepo({
      voidInvoice: vi.fn().mockResolvedValue({ invoice: voided, creditAdjustedAmount: 600 }),
    });

    const result = await voidInvoice(
      { invoiceId: "inv_test001", body: { action: "void", reason: "billing error" }, session: makeSession() },
      { repository: repo, teamFunctionsRepository: makeTeamFunctionsRepo() }
    );

    expect(result.status).toBe(200);
    if (!result.body.success) throw new Error("Expected success");
    expect(result.body.data.creditAdjustedAmount).toBe(600);
  });

  it("passes organizationId from session to repository", async () => {
    const voided = makeInvoice({ status: "void" });
    const repo = makeRepo({
      voidInvoice: vi.fn().mockResolvedValue({ invoice: voided, creditAdjustedAmount: 0 }),
    });

    await voidInvoice(
      { invoiceId: "inv_test001", body: { action: "void", reason: "test reason" }, session: makeSession() },
      { repository: repo, teamFunctionsRepository: makeTeamFunctionsRepo() }
    );

    expect(repo.voidInvoice).toHaveBeenCalledWith("inv_test001", "org_1", "test reason");
  });
});

// ---------------------------------------------------------------------------
// issueInvoice (NHO-30)
// ---------------------------------------------------------------------------

describe("issueInvoice", () => {
  it("returns 401 when session is null", async () => {
    const result = await issueInvoice(
      {
        body: { organizationId: "org_1", leaseId: "lease_1", period: "2026-04" },
        session: null
      },
      {
        repository: makeRepo(),
        leaseRepository: makeLeaseRepo(),
        teamFunctionsRepository: makeTeamFunctionsRepo(),
        createLedgerPublicId: () => "fle_test"
      }
    );
    expect(result.status).toBe(401);
  });

  it("returns 400 when period is invalid", async () => {
    const result = await issueInvoice(
      {
        body: { organizationId: "org_1", leaseId: "lease_1", period: "2026-13" },
        session: makeSession()
      },
      {
        repository: makeRepo(),
        leaseRepository: makeLeaseRepo(),
        teamFunctionsRepository: makeTeamFunctionsRepo(),
        createLedgerPublicId: () => "fle_test"
      }
    );
    expect(result.status).toBe(400);
  });

  it("returns 404 when lease is missing", async () => {
    const result = await issueInvoice(
      {
        body: { organizationId: "org_1", leaseId: "lease_missing", period: "2026-04" },
        session: makeSession()
      },
      {
        repository: makeRepo(),
        leaseRepository: makeLeaseRepo({
          getLeaseById: vi.fn().mockResolvedValue(null)
        }),
        teamFunctionsRepository: makeTeamFunctionsRepo(),
        createLedgerPublicId: () => "fle_test"
      }
    );
    expect(result.status).toBe(404);
  });

  it("returns 201 and posts draft totals via repository", async () => {
    const invoice = makeInvoice({ currencyCode: "USD", totalAmount: 1250 });
    const repo = makeRepo({
      issueInvoice: vi.fn().mockResolvedValue({
        invoice,
        legacyChargeLinked: false,
        ledgerChargeEventId: 99
      })
    });
    const leaseRepo = makeLeaseRepo({
      listLeaseChargeTemplates: vi.fn().mockResolvedValue([
        {
          id: "ct_fee",
          organizationId: "org_1",
          leaseId: "lease_1",
          label: "Charges",
          chargeType: "fee",
          amount: 50,
          currencyCode: "USD",
          frequency: "monthly",
          startDate: "2026-01-01",
          endDate: null,
          createdAtIso: "2026-01-01T00:00:00.000Z"
        }
      ])
    });

    const result = await issueInvoice(
      {
        body: { organizationId: "org_1", leaseId: "lease_1", period: "2026-04" },
        session: makeSession()
      },
      {
        repository: repo,
        leaseRepository: leaseRepo,
        teamFunctionsRepository: makeTeamFunctionsRepo(),
        createLedgerPublicId: () => "fle_test",
        todayIsoDate: () => "2026-04-01"
      }
    );

    expect(result.status).toBe(201);
    if (!result.body.success) throw new Error("Expected success");
    expect(result.body.data.invoice.id).toBe("inv_test001");
    expect(result.body.data.ledgerChargeEventId).toBe(99);
    expect(repo.issueInvoice).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org_1",
        leaseId: "lease_1",
        period: "2026-04",
        issueDate: "2026-04-01",
        dueDate: "2026-04-05",
        currencyCode: "USD",
        totalAmount: 1250
      })
    );
  });

  it("returns 409 when invoice already issued for period", async () => {
    const repo = makeRepo({
      issueInvoice: vi.fn().mockRejectedValue(new Error("INVOICE_ALREADY_ISSUED_FOR_PERIOD"))
    });

    const result = await issueInvoice(
      {
        body: { organizationId: "org_1", leaseId: "lease_1", period: "2026-04" },
        session: makeSession()
      },
      {
        repository: repo,
        leaseRepository: makeLeaseRepo(),
        teamFunctionsRepository: makeTeamFunctionsRepo(),
        createLedgerPublicId: () => "fle_test"
      }
    );

    expect(result.status).toBe(409);
  });

  it("NHO-34: future period uses amended rent; past period keeps prior term", async () => {
    const issueInvoiceMock = vi.fn().mockImplementation(async (input: { totalAmount: number; period: string }) => ({
      invoice: makeInvoice({
        period: input.period,
        totalAmount: input.totalAmount,
        currencyCode: "USD"
      }),
      legacyChargeLinked: false,
      ledgerChargeEventId: 1
    }));
    const repo = makeRepo({ issueInvoice: issueInvoiceMock });
    const leaseRepo = makeLeaseRepo({
      getLeaseById: vi.fn().mockResolvedValue(makeLease({ monthlyRentAmount: 1500 })),
      listLeaseEconomicTerms: vi.fn().mockResolvedValue([
        { effectiveDate: "2026-01-01", monthlyRentAmount: 1200 },
        { effectiveDate: "2026-05-01", monthlyRentAmount: 1500 }
      ])
    });

    const past = await issueInvoice(
      {
        body: { organizationId: "org_1", leaseId: "lease_1", period: "2026-04" },
        session: makeSession()
      },
      {
        repository: repo,
        leaseRepository: leaseRepo,
        teamFunctionsRepository: makeTeamFunctionsRepo(),
        createLedgerPublicId: () => "fle_past",
        todayIsoDate: () => "2026-04-01"
      }
    );
    expect(past.status).toBe(201);
    expect(issueInvoiceMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ period: "2026-04", totalAmount: 1200 })
    );

    const future = await issueInvoice(
      {
        body: { organizationId: "org_1", leaseId: "lease_1", period: "2026-06" },
        session: makeSession()
      },
      {
        repository: repo,
        leaseRepository: leaseRepo,
        teamFunctionsRepository: makeTeamFunctionsRepo(),
        createLedgerPublicId: () => "fle_future",
        todayIsoDate: () => "2026-06-01"
      }
    );
    expect(future.status).toBe(201);
    expect(issueInvoiceMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ period: "2026-06", totalAmount: 1500 })
    );
  });
});
