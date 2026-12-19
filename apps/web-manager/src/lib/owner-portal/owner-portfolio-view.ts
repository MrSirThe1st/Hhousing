import type { LeaseWithTenantView, PropertyWithUnitsView } from "@hhousing/api-contracts";
import type { Payment, ReportingCurrencyConversion } from "@hhousing/domain";
import { addCurrencyTotals, subtractCurrencyTotals } from "@hhousing/domain";
import type { CurrencyTotal } from "../finance-reporting.types";
import type { OwnerPortfolioBundle } from "./owner-portfolio";

export interface OwnerPortfolioPaymentRow {
  payment: Payment;
  lease: LeaseWithTenantView | null;
  property: PropertyWithUnitsView["property"] | null;
  propertyName: string;
  unitNumber: string | null;
}

export interface OwnerPortfolioPropertyRow {
  property: PropertyWithUnitsView["property"];
  units: PropertyWithUnitsView["units"];
  occupiedUnits: number;
  activeLeases: number;
  paidTotals: CurrencyTotal[];
  expenseTotals: CurrencyTotal[];
  performanceTotals: CurrencyTotal[];
  pendingTotals: CurrencyTotal[];
}

export interface OwnerPortfolioMonthRow {
  period: string;
  label: string;
  totals: CurrencyTotal[];
}

export interface OwnerPortfolioView {
  reportingCurrency: string;
  reportingConversion: ReportingCurrencyConversion;
  monthlyCollectedConverted: Array<{ month: string; amount: number | null }>;
  propertyCollectedConverted: Record<string, number | null>;
  propertyRows: OwnerPortfolioPropertyRow[];
  paymentRows: OwnerPortfolioPaymentRow[];
  monthlyIncomeRows: OwnerPortfolioMonthRow[];
  propertyCount: number;
  unitCount: number;
  occupiedUnitCount: number;
  activeLeaseCount: number;
  paidTotals: CurrencyTotal[];
  expenseTotals: CurrencyTotal[];
  performanceTotals: CurrencyTotal[];
  pendingTotals: CurrencyTotal[];
  overdueTotals: CurrencyTotal[];
}

function monthLabel(period: string): string {
  const [year, month] = period.split("-");
  const date = new Date(Number(year), Number(month) - 1, 1);
  return new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric"
  }).format(date);
}

function addPaymentAmount(totals: CurrencyTotal[], payment: Payment): CurrencyTotal[] {
  return addCurrencyTotals(totals, [{ currencyCode: payment.currencyCode, amount: payment.amount }]);
}

export function buildOwnerPortfolioView(bundle: OwnerPortfolioBundle): OwnerPortfolioView {
  const leaseById = new Map(bundle.leases.map((lease) => [lease.id, lease]));
  const propertyByUnitId = new Map<string, PropertyWithUnitsView["property"]>();
  const unitNumberById = new Map<string, string>();
  for (const item of bundle.properties) {
    for (const unit of item.units) {
      propertyByUnitId.set(unit.id, item.property);
      unitNumberById.set(unit.id, unit.unitNumber);
    }
  }

  const paymentRows = [...bundle.payments]
    .sort((left, right) => right.dueDate.localeCompare(left.dueDate))
    .map((payment) => {
      const lease = leaseById.get(payment.leaseId) ?? null;
      const property = lease ? propertyByUnitId.get(lease.unitId) ?? null : null;
      return {
        payment,
        lease,
        property,
        propertyName: property?.name ?? "Bien non resolu",
        unitNumber: lease ? unitNumberById.get(lease.unitId) ?? null : null
      };
    });

  const propertyRows = bundle.properties
    .map((item) => {
      const unitIds = new Set(item.units.map((unit) => unit.id));
      const activeLeases = bundle.leases.filter(
        (lease) => lease.status === "active" && unitIds.has(lease.unitId)
      );
      const activeLeaseIds = new Set(activeLeases.map((lease) => lease.id));
      const relatedPayments = bundle.payments.filter((payment) => activeLeaseIds.has(payment.leaseId));
      let pendingTotals: CurrencyTotal[] = [];
      for (const payment of relatedPayments) {
        if (
          (payment.status === "pending" || payment.status === "overdue") &&
          payment.paymentKind !== "deposit"
        ) {
          pendingTotals = addPaymentAmount(pendingTotals, payment);
        }
      }

      const paidTotals = bundle.report.collectedByPropertyId[item.property.id] ?? [];
      const expenseTotals = bundle.report.expensesByPropertyId[item.property.id] ?? [];

      return {
        property: item.property,
        units: item.units,
        occupiedUnits: item.units.filter((unit) => unit.status === "occupied").length,
        activeLeases: activeLeases.length,
        paidTotals,
        expenseTotals,
        performanceTotals: subtractCurrencyTotals(paidTotals, expenseTotals),
        pendingTotals
      };
    })
    .sort((left, right) => left.property.name.localeCompare(right.property.name));

  let pendingTotals: CurrencyTotal[] = [];
  let overdueTotals: CurrencyTotal[] = [];
  for (const payment of bundle.payments) {
    if (payment.paymentKind === "deposit") {
      continue;
    }
    if (payment.status === "pending") {
      pendingTotals = addPaymentAmount(pendingTotals, payment);
    }
    if (payment.status === "overdue") {
      overdueTotals = addPaymentAmount(overdueTotals, payment);
    }
  }

  return {
    reportingCurrency: bundle.report.reportingCurrency,
    reportingConversion: bundle.report.reportingConversion,
    monthlyCollectedConverted: bundle.report.monthlyCollectedConverted,
    propertyCollectedConverted: bundle.report.propertyCollectedConverted,
    propertyRows,
    paymentRows,
    monthlyIncomeRows: bundle.report.monthlyCollected.map((row) => ({
      period: row.month,
      label: monthLabel(row.month),
      totals: row.totals
    })),
    propertyCount: bundle.properties.length,
    unitCount: bundle.properties.reduce((sum, item) => sum + item.units.length, 0),
    occupiedUnitCount: bundle.properties.reduce(
      (sum, item) => sum + item.units.filter((unit) => unit.status === "occupied").length,
      0
    ),
    activeLeaseCount: bundle.leases.filter((lease) => lease.status === "active").length,
    paidTotals: bundle.report.statement.collected,
    expenseTotals: bundle.report.statement.expenses,
    performanceTotals: bundle.report.statement.performanceNet,
    pendingTotals,
    overdueTotals
  };
}
