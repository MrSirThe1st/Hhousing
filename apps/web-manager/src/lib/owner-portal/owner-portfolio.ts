import {
  createFinanceLedgerRepositoryFromEnv,
  createOrganizationPropertyUnitRepositoryFromEnv,
  createPaymentRepositoryFromEnv,
  createTenantLeaseRepositoryFromEnv
} from "@hhousing/data-access";
import type { LeaseWithTenantView, PropertyWithUnitsView } from "@hhousing/api-contracts";
import type { Owner, Payment } from "@hhousing/domain";
import type { OwnerPortalSession } from "./server-session";
import type { OwnerLedgerIncomeOverlay } from "./owner-portfolio-view";

export interface OwnerPortfolioBundle {
  owners: Owner[];
  properties: PropertyWithUnitsView[];
  leases: LeaseWithTenantView[];
  payments: Payment[];
  /** Ledger-primary income; zeros when empty (no payments fallback). */
  ledgerIncome: OwnerLedgerIncomeOverlay;
}

export async function loadOwnerPortfolio(session: OwnerPortalSession): Promise<OwnerPortfolioBundle> {
  const propertyRepositoryResult = createOrganizationPropertyUnitRepositoryFromEnv(process.env);
  if (!propertyRepositoryResult.success) {
    throw new Error(propertyRepositoryResult.error);
  }

  const propertyRepository = propertyRepositoryResult.data;
  const leaseRepository = createTenantLeaseRepositoryFromEnv(process.env);
  const paymentRepository = createPaymentRepositoryFromEnv(process.env);
  const ledger = createFinanceLedgerRepositoryFromEnv(process.env);

  const ownerEntries = await Promise.all(
    session.accesses.map(async (access) => {
      const owner = await propertyRepository.getOwnerById(access.ownerId, access.organizationId);
      if (!owner) {
        return null;
      }

      const properties = await propertyRepository.listPropertiesWithUnits(access.organizationId, {
        ownerId: access.ownerId
      });

      const unitIds = new Set(properties.flatMap((item) => item.units.map((unit) => unit.id)));
      const leases = leaseRepository.listLeasesByOrganizationAndUnitIds
        ? await leaseRepository.listLeasesByOrganizationAndUnitIds(access.organizationId, [...unitIds])
        : (await leaseRepository.listLeasesByOrganization(access.organizationId)).filter((lease) =>
            unitIds.has(lease.unitId)
          );
      const leaseIds = leases.map((lease) => lease.id);
      const payments = paymentRepository.listPaymentsByOrganizationAndLeaseIds
        ? await paymentRepository.listPaymentsByOrganizationAndLeaseIds(
            access.organizationId,
            leaseIds
          )
        : (await paymentRepository.listPayments({ organizationId: access.organizationId })).filter(
            (payment) => leaseIds.includes(payment.leaseId)
          );

      // Wide window: owner dashboard shows all-time collected from ledger for scoped leases.
      const collected = await ledger.sumCollectedRevenue({
        organizationId: access.organizationId,
        from: "1970-01-01",
        to: "2999-12-31",
        leaseIds
      });

      const paidByPropertyId: Record<string, number> = {};
      for (const property of collected.propertyRevenue) {
        const amount = property.totals.reduce((sum, total) => sum + total.amount, 0);
        paidByPropertyId[property.propertyId] = amount;
      }

      const paidAmount = collected.revenueTotals.reduce((sum, total) => sum + total.amount, 0);
      const monthlyIncome = collected.monthlyRevenue.map((row) => ({
        period: row.month,
        amount: row.totals.reduce((sum, total) => sum + total.amount, 0)
      }));

      return {
        owner,
        properties,
        leases,
        payments,
        ledgerIncome: {
          paidAmount,
          paidByPropertyId,
          monthlyIncome
        } satisfies OwnerLedgerIncomeOverlay
      };
    })
  );

  const existingEntries = ownerEntries.filter(
    (entry): entry is NonNullable<typeof entry> => entry !== null
  );

  const mergedPaidByPropertyId: Record<string, number> = {};
  let paidAmount = 0;
  const monthlyMap = new Map<string, number>();
  for (const entry of existingEntries) {
    paidAmount += entry.ledgerIncome.paidAmount;
    for (const [propertyId, amount] of Object.entries(entry.ledgerIncome.paidByPropertyId)) {
      mergedPaidByPropertyId[propertyId] = (mergedPaidByPropertyId[propertyId] ?? 0) + amount;
    }
    for (const row of entry.ledgerIncome.monthlyIncome) {
      monthlyMap.set(row.period, (monthlyMap.get(row.period) ?? 0) + row.amount);
    }
  }

  return {
    owners: existingEntries.map((entry) => entry.owner),
    properties: existingEntries.flatMap((entry) => entry.properties),
    leases: existingEntries.flatMap((entry) => entry.leases),
    payments: existingEntries.flatMap((entry) => entry.payments),
    ledgerIncome: {
      paidAmount,
      paidByPropertyId: mergedPaidByPropertyId,
      monthlyIncome: [...monthlyMap.entries()].map(([period, amount]) => ({ period, amount }))
    }
  };
}
