import { describe, expect, it, vi } from "vitest";
import type { AuthSession } from "@hhousing/api-contracts";
import type { PaymentRepository, TenantLeaseRepository } from "@hhousing/data-access";
import type { TeamPermissionRepository } from "../organizations/permissions";
import { createLease } from "./lease";

const operatorSession: AuthSession = {
  userId: "user-1",
  role: "operator",
  organizationId: "org-1",
  capabilities: { canOwnProperties: false },
  memberships: [
    {
      id: "m-1",
      userId: "user-1",
      organizationId: "org-1",
      organizationName: "Org 1",
      role: "operator",
      status: "active",
      capabilities: { canOwnProperties: false },
      createdAtIso: "2026-03-31T00:00:00.000Z"
    }
  ]
};

function createTeamFunctionsRepositoryMock(permissions: string[]): TeamPermissionRepository {
  return {
    listMemberFunctions: vi.fn().mockResolvedValue([
      {
        id: "fn-1",
        organizationId: "org-1",
        functionCode: "LEASING_AGENT",
        displayName: "Leasing Agent",
        description: null,
        permissions,
        createdAt: new Date("2026-03-31T00:00:00.000Z")
      }
    ])
  };
}

function createPaymentRepositoryMock(): PaymentRepository {
  return {
    createPayment: vi.fn().mockResolvedValue({
      id: "pay-1",
      organizationId: "org-1",
      leaseId: "lease-1",
      tenantId: "tenant-1",
      amount: 200,
      currencyCode: "CDF",
      dueDate: "2026-04-01",
      paidDate: null,
      status: "pending",
      signedAt: null,
      signingMethod: null,
      activatedAtIso: null,
      note: "Caution principale",
      paymentKind: "deposit",
      billingFrequency: "one_time",
      sourceLeaseChargeTemplateId: "charge-1",
      isInitialCharge: true,
      chargePeriod: null,
      paymentMethod: null,
      createdAtIso: "2026-03-31T00:00:00.000Z"
    }),
    markPaymentPaid: vi.fn(),
    cancelPayment: vi.fn(),
    listPayments: vi.fn(),
    listPaymentsPage: vi.fn().mockResolvedValue({ payments: [], nextCursor: null }),
    getPaymentStatusCounts: vi.fn().mockResolvedValue({
      total: 0,
      pending: 0,
      paid: 0,
      overdue: 0,
      cancelled: 0
    }),
    listOrganizationsWithPendingPayments: vi.fn().mockResolvedValue([]),
    sumRevenuePayments: vi.fn().mockResolvedValue({
      revenueTotals: [],
      depositLiabilityTotals: [],
      recordedPaymentCount: 0,
      recordedDepositCount: 0,
      propertyRevenue: [],
      monthlyRevenue: []
    }),
    listRevenuePaymentsPage: vi.fn().mockResolvedValue({ rows: [], nextCursor: null }),
    listPaymentsByTenantAuthUserId: vi.fn(),
    getPaymentById: vi.fn(),
    listOrganizationsWithActiveRecurringCharges: vi.fn().mockResolvedValue([]),
    updateOverduePayments: vi.fn(),
    generateMonthlyCharges: vi.fn(),
    getDashboardPaymentFinanceSnapshot: vi.fn(),
    listDashboardWatchlistPayments: vi.fn(),
    sumDashboardRentTrendByMonth: vi.fn(),
    countSidebarPaymentBadges: vi.fn()
  };
}

const sampleTenantWithPhone = {
  id: "tenant-1",
  organizationId: "org-1",
  authUserId: null,
  fullName: "Tenant One",
  email: "tenant@example.com",
  phone: "+243812345678",
  whatsappNumber: null,
  whatsappOptIn: false,
  dateOfBirth: null,
  photoUrl: null,
  employmentStatus: null,
  jobTitle: null,
  monthlyIncome: null,
  numberOfOccupants: null,
  accountStatus: "active" as const,
  deletionRequestedAtIso: null,
  deletedAtIso: null,
  createdAtIso: "2026-03-31T00:00:00.000Z"
};

describe("createLease", () => {
  it("does not notify when the persisted lease is pending", async () => {
    const notifyActivation = vi.fn();
    const repository = {
      createLease: vi.fn().mockResolvedValue({
        id: "lease-1",
        organizationId: "org-1",
        unitId: "unit-1",
        tenantId: "tenant-1",
        startDate: "2026-04-01",
        endDate: null,
        monthlyRentAmount: 500,
        currencyCode: "CDF",
        termType: "month_to_month",
        fixedTermMonths: null,
        autoRenewToMonthly: false,
        paymentFrequency: "monthly",
        paymentStartDate: "2026-04-01",
        dueDayOfMonth: 1,
        depositAmount: 200,
        moveInMode: "standard",
        depositSettledExternally: false,
        depositSettledNote: null,
        status: "pending",
        signedAt: null,
        signingMethod: null,
        activatedAtIso: null,
        createdAtIso: "2026-03-31T00:00:00.000Z"
      }),
      createTenant: vi.fn(),
      revokeActiveTenantInvitations: vi.fn().mockResolvedValue(undefined),
      createTenantInvitation: vi.fn().mockResolvedValue({
        id: "tin-1",
        tenantId: "tenant-1",
        organizationId: "org-1",
        email: "tenant@example.com",
        tokenHash: "hash",
        expiresAtIso: "2026-04-09T00:00:00.000Z",
        createdByUserId: "user-1",
        usedAtIso: null,
        revokedAtIso: null,
        createdAtIso: "2026-03-31T00:00:00.000Z"
      }),
      getTenantInvitationPreviewByTokenHash: vi.fn(),
      markTenantInvitationUsed: vi.fn(),
      linkTenantAuthUser: vi.fn(),
      listLeasesByOrganization: vi.fn(),
      getCurrentLeaseByTenantAuthUserId: vi.fn(),
      listTenantsByOrganization: vi.fn(),
      getTenantById: vi.fn().mockResolvedValue(sampleTenantWithPhone),
      findTenantByNormalizedPhone: vi.fn(),
      findTenantByEmail: vi.fn(),
      getLeaseById: vi.fn(),
      getMoveOutByLeaseId: vi.fn(),
      listMoveOutsByOrganization: vi.fn(),
      getLatestLedgerEventId: vi.fn(),
      upsertMoveOut: vi.fn(),
      upsertMoveOutInspection: vi.fn(),
      closeMoveOut: vi.fn(),
      replaceMoveOutCharges: vi.fn(),
      updateTenant: vi.fn(),
      updateTenantMobileProfile: vi.fn(),
      updateLease: vi.fn(),
      deleteTenant: vi.fn()
    } as unknown as TenantLeaseRepository;
    const paymentRepository = createPaymentRepositoryMock();

    const response = await createLease(
      {
        session: operatorSession,
        body: {
          organizationId: "org-1",
          unitId: "unit-1",
          tenantId: "tenant-1",
          startDate: "2026-04-01",
          endDate: null,
          monthlyRentAmount: 500,
          currencyCode: "CDF",
          paymentStartDate: "2026-04-01",
          dueDayOfMonth: 1,
          charges: [
            {
              label: "Caution principale",
              chargeType: "deposit",
              amount: 200,
              currencyCode: "CDF",
              frequency: "one_time",
              startDate: "2026-04-01"
            }
          ]
        }
      },
      {
        repository,
        paymentRepository,
        teamFunctionsRepository: createTeamFunctionsRepositoryMock(["create_lease"]),
        createId: () => "lease-1",
        notifyActivation,
        createPaymentId: () => "pay-1"
      }
    );

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(repository.createLease).toHaveBeenCalledTimes(1);
    expect(repository.createLease).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "active",
        moveInMode: "standard",
        depositSettledExternally: false,
        depositAmount: 200,
        paymentFrequency: "monthly",
        dueDayOfMonth: 1,
        signedAt: "2026-04-01",
        signingMethod: "physical",
        charges: [
          expect.objectContaining({
            chargeType: "deposit",
            amount: 200,
            startDate: "2026-04-01"
          })
        ]
      })
    );
    expect(paymentRepository.createPayment).toHaveBeenCalledTimes(2);
    expect(notifyActivation).not.toHaveBeenCalled();
    expect(repository.createTenantInvitation).not.toHaveBeenCalled();
  });

  it("creates an active existing-tenant lease with external deposit payment", async () => {
    const notifyActivation = vi.fn().mockRejectedValue(new Error("unavailable"));
    const repository = {
      createLease: vi.fn().mockResolvedValue({
        id: "lease-2",
        organizationId: "org-1",
        unitId: "unit-1",
        tenantId: "tenant-1",
        startDate: "2025-01-01",
        endDate: null,
        monthlyRentAmount: 500,
        currencyCode: "CDF",
        termType: "month_to_month",
        fixedTermMonths: null,
        autoRenewToMonthly: false,
        paymentFrequency: "monthly",
        paymentStartDate: "2026-07-01",
        dueDayOfMonth: 1,
        depositAmount: 300,
        moveInMode: "existing_tenant",
        depositSettledExternally: true,
        depositSettledNote: "Paid before onboarding",
        status: "active",
        signedAt: "2025-01-01",
        signingMethod: "physical",
        activatedAtIso: "2026-03-31T00:00:00.000Z",
        createdAtIso: "2026-03-31T00:00:00.000Z"
      }),
      createTenant: vi.fn(),
      revokeActiveTenantInvitations: vi.fn().mockResolvedValue(undefined),
      createTenantInvitation: vi.fn(),
      getTenantInvitationPreviewByTokenHash: vi.fn(),
      markTenantInvitationUsed: vi.fn(),
      linkTenantAuthUser: vi.fn(),
      listLeasesByOrganization: vi.fn(),
      getCurrentLeaseByTenantAuthUserId: vi.fn(),
      listTenantsByOrganization: vi.fn(),
      getTenantById: vi.fn().mockResolvedValue(sampleTenantWithPhone),
      findTenantByNormalizedPhone: vi.fn(),
      findTenantByEmail: vi.fn(),
      getLeaseById: vi.fn(),
      getMoveOutByLeaseId: vi.fn(),
      listMoveOutsByOrganization: vi.fn(),
      getLatestLedgerEventId: vi.fn(),
      upsertMoveOut: vi.fn(),
      upsertMoveOutInspection: vi.fn(),
      closeMoveOut: vi.fn(),
      replaceMoveOutCharges: vi.fn(),
      updateTenant: vi.fn(),
      updateTenantMobileProfile: vi.fn(),
      updateLease: vi.fn(),
      deleteTenant: vi.fn()
    } as unknown as TenantLeaseRepository;
    const paymentRepository = createPaymentRepositoryMock();

    const response = await createLease(
      {
        session: operatorSession,
        body: {
          organizationId: "org-1",
          unitId: "unit-1",
          tenantId: "tenant-1",
          startDate: "2025-01-01",
          endDate: null,
          monthlyRentAmount: 500,
          currencyCode: "CDF",
          paymentStartDate: "2026-07-01",
          moveInMode: "existing_tenant",
          activateImmediately: true,
          skipInitialChargeTypes: ["deposit", "first_rent"],
          externalDepositAmount: 300,
          externalDepositNote: "Paid before onboarding"
        }
      },
      {
        repository,
        paymentRepository,
        teamFunctionsRepository: createTeamFunctionsRepositoryMock(["create_lease"]),
        createId: () => "lease-2",
        notifyActivation,
        createPaymentId: () => "pay-ext"
      }
    );

    expect(response.status).toBe(201);
    expect(notifyActivation).toHaveBeenCalledOnce();
    expect(repository.createLease).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "active",
        moveInMode: "existing_tenant",
        depositSettledExternally: true,
        depositAmount: 300
      })
    );
    expect(paymentRepository.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 300,
        paymentKind: "deposit",
        isInitialCharge: false,
        status: "paid",
        note: "Paid before onboarding"
      })
    );
  });

  it("returns validation error when unit is not vacant", async () => {
    const repository = {
      createLease: vi.fn().mockRejectedValue(new Error("UNIT_NOT_AVAILABLE")),
      createTenant: vi.fn(),
      revokeActiveTenantInvitations: vi.fn().mockResolvedValue(undefined),
      createTenantInvitation: vi.fn(),
      getTenantInvitationPreviewByTokenHash: vi.fn(),
      markTenantInvitationUsed: vi.fn(),
      linkTenantAuthUser: vi.fn(),
      listLeasesByOrganization: vi.fn(),
      getCurrentLeaseByTenantAuthUserId: vi.fn(),
      listTenantsByOrganization: vi.fn(),
      getTenantById: vi.fn().mockResolvedValue(sampleTenantWithPhone),
      findTenantByNormalizedPhone: vi.fn(),
      findTenantByEmail: vi.fn(),
      getLeaseById: vi.fn(),
      getMoveOutByLeaseId: vi.fn(),
      listMoveOutsByOrganization: vi.fn(),
      getLatestLedgerEventId: vi.fn(),
      upsertMoveOut: vi.fn(),
      upsertMoveOutInspection: vi.fn(),
      closeMoveOut: vi.fn(),
      replaceMoveOutCharges: vi.fn(),
      updateTenant: vi.fn(),
      updateTenantMobileProfile: vi.fn(),
      updateLease: vi.fn(),
      deleteTenant: vi.fn()
    } as unknown as TenantLeaseRepository;
    const paymentRepository = createPaymentRepositoryMock();

    const response = await createLease(
      {
        session: operatorSession,
        body: {
          organizationId: "org-1",
          unitId: "unit-1",
          tenantId: "tenant-1",
          startDate: "2026-04-01",
          endDate: null,
          monthlyRentAmount: 500,
          currencyCode: "CDF"
        }
      },
      {
        repository,
        paymentRepository,
        teamFunctionsRepository: createTeamFunctionsRepositoryMock(["create_lease"]),
        createId: () => "lease-1",
        createPaymentId: () => "pay-1"
      }
    );

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      code: "VALIDATION_ERROR",
      error: "Le logement doit exister et être libre pour créer un bail"
    });
  });

  it("forbids create when an operator lacks create_lease permission", async () => {
    const repository = {
      createLease: vi.fn(),
      createTenant: vi.fn(),
      revokeActiveTenantInvitations: vi.fn().mockResolvedValue(undefined),
      createTenantInvitation: vi.fn(),
      getTenantInvitationPreviewByTokenHash: vi.fn(),
      markTenantInvitationUsed: vi.fn(),
      linkTenantAuthUser: vi.fn(),
      listLeasesByOrganization: vi.fn(),
      getCurrentLeaseByTenantAuthUserId: vi.fn(),
      listTenantsByOrganization: vi.fn(),
      getTenantById: vi.fn().mockResolvedValue(sampleTenantWithPhone),
      findTenantByNormalizedPhone: vi.fn(),
      findTenantByEmail: vi.fn(),
      getLeaseById: vi.fn(),
      getMoveOutByLeaseId: vi.fn(),
      listMoveOutsByOrganization: vi.fn(),
      getLatestLedgerEventId: vi.fn(),
      upsertMoveOut: vi.fn(),
      upsertMoveOutInspection: vi.fn(),
      closeMoveOut: vi.fn(),
      replaceMoveOutCharges: vi.fn(),
      updateTenant: vi.fn(),
      updateTenantMobileProfile: vi.fn(),
      updateLease: vi.fn(),
      deleteTenant: vi.fn()
    } as unknown as TenantLeaseRepository;
    const paymentRepository = createPaymentRepositoryMock();

    const response = await createLease(
      {
        session: operatorSession,
        body: {
          organizationId: "org-1",
          unitId: "unit-1",
          tenantId: "tenant-1",
          startDate: "2026-04-01",
          endDate: null,
          monthlyRentAmount: 500,
          currencyCode: "CDF"
        }
      },
      {
        repository,
        paymentRepository,
        teamFunctionsRepository: createTeamFunctionsRepositoryMock(["view_lease"]),
        createId: () => "lease-1",
        createPaymentId: () => "pay-1"
      }
    );

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      code: "FORBIDDEN",
      error: "Missing permission: create_lease"
    });
    expect(repository.createLease).not.toHaveBeenCalled();
  });

});
