import type { MembershipAuthSession } from "@hhousing/api-contracts";
import {
  createFinanceLedgerRepo,
  createMaintenanceRepo,
  createPaymentRepo,
  createRepositoryFromEnv,
  createTenantLeaseRepo
} from "../app/api/shared";
import { getNow } from "./time";
import type {
  DashboardCurrencyTotal,
  DashboardInitialData,
  DashboardTrendBucket,
  DashboardWatchlistItem,
  LoadDashboardOverviewOptions
} from "./dashboard-overview.types";

const WATCHLIST_LIMIT = 8;
const LEASE_ENDING_SOON_DAYS = 30;
const TREND_MONTHS = 12;

function zeroTotal(currencyCode: string): DashboardCurrencyTotal {
  return { currencyCode, amount: 0 };
}

function emptyInitial(selectedCurrency: string): DashboardInitialData {
  return {
    attention: {
      overdue: { count: 0, amount: 0, currencyCode: selectedCurrency },
      leasesEndingSoon: { count: 0, nextEndDate: null },
      urgentMaintenance: { count: 0 }
    },
    finances: {
      paid: zeroTotal(selectedCurrency),
      overdue: zeroTotal(selectedCurrency)
    },
    portfolio: {
      properties: 0,
      units: 0,
      tenants: 0,
      occupiedUnits: 0,
      occupancyRate: 0
    },
    watchlist: []
  };
}

function getTodayUtcIsoDate(): string {
  const now = getNow();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    .toISOString()
    .slice(0, 10);
}

function getCurrentMonthBounds(): { monthStart: string; monthEndExclusive: string } {
  const now = getNow();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const monthEndExclusive = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return {
    monthStart: monthStart.toISOString().slice(0, 10),
    monthEndExclusive: monthEndExclusive.toISOString().slice(0, 10)
  };
}

function getTrendWindow(): { fromDate: string; toDateExclusive: string } {
  const now = getNow();
  const fromDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (TREND_MONTHS - 1), 1))
    .toISOString()
    .slice(0, 10);
  const toDateExclusive = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
    .toISOString()
    .slice(0, 10);
  return { fromDate, toDateExclusive };
}

function getRecentMonthKeys(count: number): string[] {
  const now = getNow();
  const monthKeys: string[] = [];

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const monthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    monthKeys.push(monthDate.toISOString().slice(0, 7));
  }

  return monthKeys;
}

function formatTrendMonthLabel(month: string): string {
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1;

  return new Intl.DateTimeFormat("fr-FR", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, monthIndex, 1)));
}

function formatIsoDate(isoDate: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(`${isoDate}T00:00:00Z`));
}

function formatMoney(amount: number, currencyCode: string): string {
  return `${amount.toLocaleString("fr-FR")} ${currencyCode}`;
}

function getDayDiff(fromIsoDate: string, toIsoDate: string): number {
  const from = new Date(`${fromIsoDate}T00:00:00Z`);
  const to = new Date(`${toIsoDate}T00:00:00Z`);
  return Math.floor((to.getTime() - from.getTime()) / 86400000);
}

function buildWatchlist(input: {
  payments: Array<{
    id: string;
    status: "overdue" | "pending";
    amount: number;
    currencyCode: string;
    dueDate: string;
    tenantName: string;
    unitLabel: string;
  }>;
  leasesEndingSoon: Array<{ id: string; tenantFullName: string; endDate: string; daysUntil: number }>;
  urgentMaintenance?: Array<{ id: string; title: string }>;
  todayIsoDate: string;
}): DashboardWatchlistItem[] {
  const items: Array<DashboardWatchlistItem & { rank: number }> = [];

  for (const payment of input.payments) {
    if (payment.status === "overdue") {
      const daysLate = Math.max(0, getDayDiff(payment.dueDate, input.todayIsoDate));
      items.push({
        id: `overdue:${payment.id}`,
        kind: "overdue",
        title: `Loyer en retard — ${payment.unitLabel}`,
        detail: payment.tenantName,
        meta: formatMoney(payment.amount, payment.currencyCode),
        href: "/dashboard/payments",
        rank: 1000 + daysLate
      });
      continue;
    }

    items.push({
      id: `pending:${payment.id}`,
      kind: "pending",
      title: `Loyer en attente — ${payment.unitLabel}`,
      detail: payment.tenantName,
      meta: formatMoney(payment.amount, payment.currencyCode),
      href: "/dashboard/payments",
      rank: 400
    });
  }

  for (const request of input.urgentMaintenance ?? []) {
    items.push({
      id: `maintenance:${request.id}`,
      kind: "maintenance",
      title: request.title,
      detail: "Demande urgente",
      meta: "Urgent",
      href: `/dashboard/maintenance/${request.id}`,
      rank: 950
    });
  }

  for (const lease of input.leasesEndingSoon) {
    items.push({
      id: `lease:${lease.id}`,
      kind: "lease",
      title: `Contrat — ${lease.tenantFullName}`,
      detail: `Fin le ${formatIsoDate(lease.endDate)}`,
      meta: `${lease.daysUntil} jour${lease.daysUntil === 1 ? "" : "s"}`,
      href: `/dashboard/leases/${lease.id}`,
      rank: 600 - lease.daysUntil
    });
  }

  return items
    .sort((left, right) => right.rank - left.rank)
    .slice(0, WATCHLIST_LIMIT)
    .map(({ rank: _rank, ...item }) => item);
}

/**
 * Fast first-paint dashboard payload: one SQL query per domain, no full table dumps.
 * V1: no expenses, tasks, or messaging on this path.
 */
export async function loadDashboardInitial(
  session: MembershipAuthSession,
  options: LoadDashboardOverviewOptions
): Promise<DashboardInitialData> {
  const { selectedCurrency } = options;
  const includeFinance = options.includeFinance !== false;
  const propertyRepo = createRepositoryFromEnv();

  if (!propertyRepo.success) {
    return emptyInitial(selectedCurrency);
  }

  const { monthStart, monthEndExclusive } = getCurrentMonthBounds();
  const todayIsoDate = getTodayUtcIsoDate();
  const paymentRepo = createPaymentRepo();
  const ledger = createFinanceLedgerRepo();
  const leaseRepo = createTenantLeaseRepo();

  try {
    // Two waves to avoid opening too many cold pooler connections at once.
    // Wave 1: KPI cards (must succeed for a useful first paint).
    // Paid MTD is ledger-primary; overdue remains operational (payments).
    const [paymentFinance, ledgerPaidAmount, portfolioCounts, leaseSnapshot] = await Promise.all([
      includeFinance
        ? paymentRepo.getDashboardPaymentFinanceSnapshot(
            session.organizationId,
            selectedCurrency,
            monthStart,
            monthEndExclusive
          )
        : Promise.resolve({ paidAmount: 0, overdueCount: 0, overdueAmount: 0 }),
      includeFinance
        ? ledger.sumDashboardCollectedInPeriod(
            session.organizationId,
            selectedCurrency,
            monthStart,
            monthEndExclusive
          )
        : Promise.resolve(0),
      propertyRepo.data.getPortfolioCounts(session.organizationId),
      leaseRepo.getDashboardLeaseSnapshot(
        session.organizationId,
        todayIsoDate,
        LEASE_ENDING_SOON_DAYS,
        WATCHLIST_LIMIT
      )
    ]);

    // Wave 2: secondary widgets (best-effort).
    const [watchlistPayments, urgentMaintenance] = await Promise.all([
      includeFinance
        ? paymentRepo
            .listDashboardWatchlistPayments(session.organizationId, selectedCurrency, WATCHLIST_LIMIT)
            .catch((error) => {
              console.error("Dashboard watchlist failed", error);
              return [] as Awaited<ReturnType<typeof paymentRepo.listDashboardWatchlistPayments>>;
            })
        : Promise.resolve([] as Awaited<ReturnType<typeof paymentRepo.listDashboardWatchlistPayments>>),
      createMaintenanceRepo()
        .getDashboardUrgentMaintenanceSnapshot(session.organizationId, 5)
        .catch((error) => {
          console.error("Dashboard maintenance snapshot failed", error);
          return { urgentCount: 0, topTitle: null, items: [] as Array<{ id: string; title: string }> };
        })
    ]);

    const paid = { currencyCode: selectedCurrency, amount: ledgerPaidAmount };
    const overdue = { currencyCode: selectedCurrency, amount: paymentFinance.overdueAmount };
    const occupancyRate =
      portfolioCounts.unitCount > 0
        ? Math.round((portfolioCounts.occupiedUnitCount / portfolioCounts.unitCount) * 100)
        : 0;

    return {
      attention: {
        overdue: {
          count: paymentFinance.overdueCount,
          amount: paymentFinance.overdueAmount,
          currencyCode: selectedCurrency
        },
        leasesEndingSoon: {
          count: leaseSnapshot.endingSoonCount,
          nextEndDate: leaseSnapshot.nextEndDate
        },
        urgentMaintenance: {
          count: urgentMaintenance.urgentCount
        }
      },
      finances: { paid, overdue },
      portfolio: {
        properties: portfolioCounts.propertyCount,
        units: portfolioCounts.unitCount,
        tenants: leaseSnapshot.activeTenantCount,
        occupiedUnits: portfolioCounts.occupiedUnitCount,
        occupancyRate
      },
      watchlist: buildWatchlist({
        payments: watchlistPayments,
        leasesEndingSoon: leaseSnapshot.endingSoon,
        urgentMaintenance: urgentMaintenance.items,
        todayIsoDate
      })
    };
  } catch (error) {
    console.error("Failed to load dashboard initial data", error);
    return emptyInitial(selectedCurrency);
  }
}

/**
 * Deferred rent trend series. SQL-aggregated with a hard 12-month window.
 * V1: collected vs expected rent only (expenses deferred — do not fetch or fabricate $0 series).
 */
export async function loadDashboardTrends(
  session: MembershipAuthSession,
  selectedCurrency: string
): Promise<DashboardTrendBucket[]> {
  const { fromDate, toDateExclusive } = getTrendWindow();
  const monthKeys = getRecentMonthKeys(TREND_MONTHS);

  try {
    const paymentRepo = createPaymentRepo();
    const ledger = createFinanceLedgerRepo();
    // Collected = ledger tenant_payment credits; expected stays ops (workflow).
    const [opsRows, ledgerCollected] = await Promise.all([
      paymentRepo.sumDashboardRentTrendByMonth(
        session.organizationId,
        selectedCurrency,
        fromDate,
        toDateExclusive
      ),
      ledger.sumDashboardCollectedByMonth(
        session.organizationId,
        selectedCurrency,
        fromDate,
        toDateExclusive
      )
    ]);

    const expectedByMonth = new Map(opsRows.map((row) => [row.month, row.expectedAmount]));
    const collectedByMonth = new Map(
      ledgerCollected.map((row) => [row.month, row.collectedAmount])
    );

    return monthKeys.map((month) => ({
      month,
      label: formatTrendMonthLabel(month),
      currencyCode: selectedCurrency,
      collectedAmount: collectedByMonth.get(month) ?? 0,
      expectedAmount: expectedByMonth.get(month) ?? 0
    }));
  } catch (error) {
    console.error("Failed to load dashboard trends", error);
    // Fail closed on money series — zeros, no payments fallback for collected.
    return monthKeys.map((month) => ({
      month,
      label: formatTrendMonthLabel(month),
      currencyCode: selectedCurrency,
      collectedAmount: 0,
      expectedAmount: 0
    }));
  }
}
