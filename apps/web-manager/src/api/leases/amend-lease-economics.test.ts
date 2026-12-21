import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthSession } from "@hhousing/api-contracts";
import type { TenantLeaseRepository } from "@hhousing/data-access";
import type { TeamPermissionRepository } from "../organizations/permissions";
import { amendLeaseEconomics } from "./amend-lease-economics";

vi.mock("../audit-log", () => ({
  logOperatorAuditEvent: vi.fn().mockResolvedValue(undefined)
}));

vi.mock("../../lib/operator-context", () => ({
  isAccountOwner: vi.fn().mockResolvedValue(true)
}));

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

function makeTeamFunctionsRepo(): TeamPermissionRepository {
  return { listMemberFunctions: vi.fn().mockResolvedValue([]) };
}

describe("amendLeaseEconomics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when session is null", async () => {
    const result = await amendLeaseEconomics(
      {
        leaseId: "lease_1",
        body: {
          organizationId: "org_1",
          leaseId: "lease_1",
          effectiveDate: "2026-05-01",
          monthlyRentAmount: 1500
        },
        session: null
      },
      {
        repository: {} as TenantLeaseRepository,
        teamFunctionsRepository: makeTeamFunctionsRepo(),
        createId: () => "let_1"
      }
    );
    expect(result.status).toBe(401);
  });

  it("returns 503 when migration 0077 is not applied", async () => {
    const repository = {
      amendLeaseEconomics: vi
        .fn()
        .mockRejectedValue(new Error("LEASE_ECONOMIC_TERMS_SCHEMA_NOT_READY"))
    } as unknown as TenantLeaseRepository;

    const result = await amendLeaseEconomics(
      {
        leaseId: "lease_1",
        body: {
          organizationId: "org_1",
          leaseId: "lease_1",
          effectiveDate: "2026-05-01",
          monthlyRentAmount: 1500
        },
        session: makeSession()
      },
      {
        repository,
        teamFunctionsRepository: makeTeamFunctionsRepo(),
        createId: () => "let_1"
      }
    );

    expect(result.status).toBe(503);
    expect(result.body.success).toBe(false);
  });

  it("returns 201 with term and latest-term rent policy", async () => {
    const repository = {
      amendLeaseEconomics: vi.fn().mockResolvedValue({
        term: {
          id: "let_1",
          organizationId: "org_1",
          leaseId: "lease_1",
          effectiveDate: "2026-05-01",
          monthlyRentAmount: 1500,
          currencyCode: "USD",
          createdByUserId: "user_1",
          createdAtIso: "2026-04-01T00:00:00.000Z",
          note: null
        },
        lease: {
          id: "lease_1",
          organizationId: "org_1",
          unitId: "unit_1",
          tenantId: "ten_1",
          startDate: "2026-01-01",
          endDate: null,
          monthlyRentAmount: 1500,
          currencyCode: "USD",
          termType: "month_to_month",
          fixedTermMonths: null,
          autoRenewToMonthly: true,
          paymentFrequency: "monthly",
          paymentStartDate: "2026-01-01",
          dueDayOfMonth: 5,
          depositAmount: 1500,
          moveInMode: "standard",
          depositSettledExternally: false,
          depositSettledNote: null,
          status: "active",
          signedAt: null,
          signingMethod: null,
          activatedAtIso: null,
          createdAtIso: "2026-01-01T00:00:00.000Z"
        }
      })
    } as unknown as TenantLeaseRepository;

    const result = await amendLeaseEconomics(
      {
        leaseId: "lease_1",
        body: {
          organizationId: "org_1",
          leaseId: "lease_1",
          effectiveDate: "2026-05-01",
          monthlyRentAmount: 1500
        },
        session: makeSession()
      },
      {
        repository,
        teamFunctionsRepository: makeTeamFunctionsRepo(),
        createId: () => "let_1"
      }
    );

    expect(result.status).toBe(201);
    if (!result.body.success) throw new Error("expected success");
    expect(result.body.data.monthlyRentPolicy).toBe("latest_term_by_effective_date");
    expect(result.body.data.term.monthlyRentAmount).toBe(1500);
    expect(result.body.data.lease.monthlyRentAmount).toBe(1500);
  });
});
