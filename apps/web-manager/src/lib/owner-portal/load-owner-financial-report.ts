import {
  consolidateStatementReportingCurrency,
  createExchangeRateRepositoryFromEnv,
  listReportingPairRates,
  createFinanceLedgerRepositoryFromEnv,
  createOrganizationPropertyUnitRepositoryFromEnv,
  loadFinancialStatement,
  type LedgerReportFilters,
  type LoadedFinancialStatement
} from "@hhousing/data-access";
import {
  addCurrencyTotals,
  assembleFinancialStatementTotals,
  consolidateDatedAmounts,
  previousIsoDate,
  type ReportingCurrencyConversion,
  type StatementCurrencyTotal
} from "@hhousing/domain";
import type { ExpenseCategory } from "@hhousing/domain";
import type { OwnerPortalSession } from "./server-session";
import type { ExpenseLedgerEntry, RevenueLedgerEntry } from "../finance-reporting.types";
import {
  FINANCE_EXPORT_MAX_PAGES,
  FINANCE_EXPORT_PAGE_LIMIT,
  FinanceExportCapError
} from "../finance-export-cap";
import { mapRevenueRow } from "../load-manager-financial-report";
import { rejectIfModuleNotEntitled } from "../../api/entitlements/require-module-entitlement";

export interface OwnerFinancialScope {
  organizationId: string;
  ownerId: string;
  propertyIds: string[];
  leaseIds: string[];
  reportingCurrency: string;
}

export interface OwnerFinancialReport {
  from: string;
  to: string;
  reportingCurrency: string;
  scopes: OwnerFinancialScope[];
  statement: LoadedFinancialStatement;
  reportingConversion: ReportingCurrencyConversion;
  collectedByPropertyId: Record<string, LoadedFinancialStatement["collected"]>;
  expensesByPropertyId: Record<string, LoadedFinancialStatement["expenses"]>;
  monthlyCollected: Array<{ month: string; totals: LoadedFinancialStatement["collected"] }>;
  monthlyCollectedConverted: Array<{ month: string; amount: number | null }>;
  propertyCollectedConverted: Record<string, number | null>;
  revenueLedger: RevenueLedgerEntry[];
  expenseLedger: ExpenseLedgerEntry[];
}

function asExpenseCategory(value: string | null): ExpenseCategory {
  return (value ?? "other") as ExpenseCategory;
}

function emptyReportingConversion(reportingCurrency: string, from: string, to: string): ReportingCurrencyConversion {
  return {
    reportingCurrency,
    openingAsOfDate: previousIsoDate(from),
    closingAsOfDate: to,
    available: true,
    missingPairs: [],
    ratesUsed: [],
    collected: 0,
    expenses: 0,
    performanceNet: 0,
    receivableOpening: 0,
    receivableClosing: 0,
    depositsOpening: 0,
    depositsClosing: 0
  };
}

function mergeReportingConversions(
  conversions: ReportingCurrencyConversion[],
  reportingCurrency: string,
  from: string,
  to: string
): ReportingCurrencyConversion {
  if (conversions.length === 0) {
    return emptyReportingConversion(reportingCurrency, from, to);
  }
  if (conversions.some((item) => !item.available || item.reportingCurrency !== reportingCurrency)) {
    return {
      ...emptyReportingConversion(reportingCurrency, from, to),
      available: false,
      collected: null,
      expenses: null,
      performanceNet: null,
      receivableOpening: null,
      receivableClosing: null,
      depositsOpening: null,
      depositsClosing: null,
      missingPairs: conversions.flatMap((item) => item.missingPairs)
    };
  }

  const sum = (pick: (item: ReportingCurrencyConversion) => number | null): number =>
    conversions.reduce((total, item) => total + (pick(item) ?? 0), 0);

  return {
    reportingCurrency,
    openingAsOfDate: conversions[0]!.openingAsOfDate,
    closingAsOfDate: conversions[0]!.closingAsOfDate,
    available: true,
    missingPairs: [],
    ratesUsed: conversions.flatMap((item) => item.ratesUsed),
    collected: sum((item) => item.collected),
    expenses: sum((item) => item.expenses),
    performanceNet: sum((item) => item.performanceNet),
    receivableOpening: sum((item) => item.receivableOpening),
    receivableClosing: sum((item) => item.receivableClosing),
    depositsOpening: sum((item) => item.depositsOpening),
    depositsClosing: sum((item) => item.depositsClosing)
  };
}

function emptyStatement(filters: LedgerReportFilters): LoadedFinancialStatement {
  const totals = assembleFinancialStatementTotals({
    collected: [],
    expenses: [],
    receivable: { opening: [], periodDebits: [], periodCredits: [], closing: [] },
    deposits: { opening: [], periodCredits: [], periodDebits: [], closing: [] }
  });
  return {
    ...totals,
    filters,
    collectedSummary: {
      revenueTotals: [],
      recordedPaymentCount: 0,
      propertyRevenue: [],
      monthlyRevenue: []
    },
    expenseSummary: {
      totals: [],
      recordedExpenseCount: 0,
      propertyExpenses: [],
      monthlyExpenses: []
    },
    receivableIdentityOk: true,
    depositIdentityOk: true
  };
}

function mergeStatements(statements: LoadedFinancialStatement[], filters: LedgerReportFilters): LoadedFinancialStatement {
  if (statements.length === 0) {
    return emptyStatement(filters);
  }
  if (statements.length === 1) {
    return statements[0]!;
  }

  const collected = statements.reduce(
    (acc, item) => addCurrencyTotals(acc, item.collected),
    [] as LoadedFinancialStatement["collected"]
  );
  const expenses = statements.reduce(
    (acc, item) => addCurrencyTotals(acc, item.expenses),
    [] as LoadedFinancialStatement["expenses"]
  );
  const totals = assembleFinancialStatementTotals({
    collected,
    expenses,
    receivable: {
      opening: statements.reduce(
        (acc, item) => addCurrencyTotals(acc, item.receivable.opening),
        [] as StatementCurrencyTotal[]
      ),
      periodDebits: statements.reduce(
        (acc, item) => addCurrencyTotals(acc, item.receivable.periodDebits),
        [] as StatementCurrencyTotal[]
      ),
      periodCredits: statements.reduce(
        (acc, item) => addCurrencyTotals(acc, item.receivable.periodCredits),
        [] as StatementCurrencyTotal[]
      ),
      closing: statements.reduce(
        (acc, item) => addCurrencyTotals(acc, item.receivable.closing),
        [] as StatementCurrencyTotal[]
      )
    },
    deposits: {
      opening: statements.reduce(
        (acc, item) => addCurrencyTotals(acc, item.deposits.opening),
        [] as StatementCurrencyTotal[]
      ),
      periodCredits: statements.reduce(
        (acc, item) => addCurrencyTotals(acc, item.deposits.periodCredits),
        [] as StatementCurrencyTotal[]
      ),
      periodDebits: statements.reduce(
        (acc, item) => addCurrencyTotals(acc, item.deposits.periodDebits),
        [] as StatementCurrencyTotal[]
      ),
      closing: statements.reduce(
        (acc, item) => addCurrencyTotals(acc, item.deposits.closing),
        [] as StatementCurrencyTotal[]
      )
    }
  });

  return {
    ...totals,
    filters,
    collectedSummary: {
      revenueTotals: collected,
      recordedPaymentCount: statements.reduce((sum, item) => sum + item.collectedSummary.recordedPaymentCount, 0),
      propertyRevenue: statements.flatMap((item) => item.collectedSummary.propertyRevenue),
      monthlyRevenue: []
    },
    expenseSummary: {
      totals: expenses,
      recordedExpenseCount: statements.reduce((sum, item) => sum + item.expenseSummary.recordedExpenseCount, 0),
      propertyExpenses: statements.flatMap((item) => item.expenseSummary.propertyExpenses),
      monthlyExpenses: []
    },
    receivableIdentityOk: statements.every((item) => item.receivableIdentityOk),
    depositIdentityOk: statements.every((item) => item.depositIdentityOk)
  };
}

async function loadAllRevenueRows(
  ledger: ReturnType<typeof createFinanceLedgerRepositoryFromEnv>,
  filters: LedgerReportFilters
): Promise<RevenueLedgerEntry[]> {
  const rows: RevenueLedgerEntry[] = [];
  let cursor: string | null = null;
  for (let pageIndex = 0; pageIndex < FINANCE_EXPORT_MAX_PAGES; pageIndex += 1) {
    const page = await ledger.listRevenueLedgerPage({
      ...filters,
      limit: FINANCE_EXPORT_PAGE_LIMIT,
      cursor
    });
    rows.push(...page.rows.map(mapRevenueRow));
    cursor = page.nextCursor;
    if (!cursor) {
      return rows;
    }
  }
  throw new FinanceExportCapError("relevé propriétaire");
}

async function loadAllExpenseRows(
  ledger: ReturnType<typeof createFinanceLedgerRepositoryFromEnv>,
  filters: LedgerReportFilters
): Promise<ExpenseLedgerEntry[]> {
  const rows: ExpenseLedgerEntry[] = [];
  let cursor: string | null = null;
  for (let pageIndex = 0; pageIndex < FINANCE_EXPORT_MAX_PAGES; pageIndex += 1) {
    const page = await ledger.listExpenseLedgerPage({
      ...filters,
      limit: FINANCE_EXPORT_PAGE_LIMIT,
      cursor
    });
    rows.push(
      ...page.rows.map((row) => ({
        expenseId: row.expenseId ?? row.publicId,
        propertyId: row.propertyId,
        propertyName: row.propertyName,
        unitId: row.unitId,
        unitLabel: row.unitLabel,
        title: row.title,
        category: asExpenseCategory(row.category),
        vendorName: row.vendorName,
        payeeName: row.payeeName,
        expenseDate: row.expenseDate,
        currencyCode: row.currencyCode,
        amount: row.amount,
        note: row.note
      }))
    );
    cursor = page.nextCursor;
    if (!cursor) {
      return rows;
    }
  }
  throw new FinanceExportCapError("dépenses propriétaire");
}

export async function resolveOwnerFinancialScopes(
  session: OwnerPortalSession
): Promise<OwnerFinancialScope[]> {
  const propertyRepositoryResult = createOrganizationPropertyUnitRepositoryFromEnv(process.env);
  if (!propertyRepositoryResult.success) {
    throw new Error(propertyRepositoryResult.error);
  }

  const scopes: OwnerFinancialScope[] = [];
  for (const access of session.accesses) {
    const entitlementDenied = await rejectIfModuleNotEntitled(access.organizationId, "analytics_owner");
    if (entitlementDenied) {
      continue;
    }

    const owner = await propertyRepositoryResult.data.getOwnerById(access.ownerId, access.organizationId);
    if (!owner) {
      continue;
    }

    const properties = await propertyRepositoryResult.data.listPropertiesWithUnits(access.organizationId, {
      ownerId: access.ownerId
    });
    const organization = await propertyRepositoryResult.data.getOrganizationById(access.organizationId);
    scopes.push({
      organizationId: access.organizationId,
      ownerId: access.ownerId,
      propertyIds: properties.map((item) => item.property.id),
      leaseIds: [],
      reportingCurrency: organization?.reportingCurrency?.trim() || "USD"
    });
  }

  return scopes;
}

export async function loadOwnerFinancialReport(
  session: OwnerPortalSession,
  from: string,
  to: string,
  options?: { includeLedger?: boolean }
): Promise<OwnerFinancialReport> {
  const ledger = createFinanceLedgerRepositoryFromEnv(process.env);
  const rates = createExchangeRateRepositoryFromEnv(process.env);
  const scopes = await resolveOwnerFinancialScopes(session);
  const statements: LoadedFinancialStatement[] = [];
  const conversions: ReportingCurrencyConversion[] = [];
  const collectedByPropertyId: OwnerFinancialReport["collectedByPropertyId"] = {};
  const expensesByPropertyId: OwnerFinancialReport["expensesByPropertyId"] = {};
  const monthlyMap = new Map<string, LoadedFinancialStatement["collected"]>();
  const monthlyConverted = new Map<string, number | null>();
  const propertyCollectedConverted: Record<string, number | null> = {};
  const revenueLedger: RevenueLedgerEntry[] = [];
  const expenseLedger: ExpenseLedgerEntry[] = [];

  for (const scope of scopes) {
    const filters: LedgerReportFilters = {
      organizationId: scope.organizationId,
      from,
      to,
      propertyIds: scope.propertyIds,
      includeOrgGeneralExpenses: false
    };
    const statement = await loadFinancialStatement(ledger, filters);
    statements.push(statement);
    const conversion = await consolidateStatementReportingCurrency(
      statement,
      scope.reportingCurrency,
      rates,
      ledger
    );
    conversions.push(conversion);
    const closingRates = await listReportingPairRates(
      rates,
      scope.organizationId,
      scope.reportingCurrency,
      to
    );

    for (const property of statement.collectedSummary.propertyRevenue) {
      collectedByPropertyId[property.propertyId] = property.totals;
    }
    for (const property of statement.expenseSummary.propertyExpenses) {
      if (property.propertyId) {
        expensesByPropertyId[property.propertyId] = property.totals;
      }
    }
    for (const month of statement.collectedSummary.monthlyRevenue) {
      monthlyMap.set(month.month, addCurrencyTotals(monthlyMap.get(month.month) ?? [], month.totals));
    }

    let scopeRevenueRows: RevenueLedgerEntry[] = [];
    let revenueCapExceeded = false;
    try {
      scopeRevenueRows = await loadAllRevenueRows(ledger, filters);
    } catch (error) {
      if (!(error instanceof FinanceExportCapError)) {
        throw error;
      }
      if (options?.includeLedger) {
        throw error;
      }
      revenueCapExceeded = true;
    }

    const propertyRows = new Map<string, Array<{ date: string; amount: number; currencyCode: string }>>();
    const monthRows = new Map<string, Array<{ date: string; amount: number; currencyCode: string }>>();
    for (const row of scopeRevenueRows) {
      const dated = { date: row.paidDate, amount: row.amount, currencyCode: row.currencyCode };
      if (row.propertyId) {
        propertyRows.set(row.propertyId, [...(propertyRows.get(row.propertyId) ?? []), dated]);
      }
      const month = row.paidDate.slice(0, 7);
      monthRows.set(month, [...(monthRows.get(month) ?? []), dated]);
    }

    for (const property of statement.collectedSummary.propertyRevenue) {
      const convertedProperty = consolidateDatedAmounts({
        rows: propertyRows.get(property.propertyId) ?? [],
        reportingCurrency: scope.reportingCurrency,
        rates: closingRates
      });
      const rowsReady =
        conversion.available &&
        !revenueCapExceeded &&
        (scopeRevenueRows.length > 0 || statement.collectedSummary.recordedPaymentCount === 0);
      propertyCollectedConverted[property.propertyId] = rowsReady ? convertedProperty.amount : null;
    }
    for (const month of statement.collectedSummary.monthlyRevenue) {
      const convertedMonth = consolidateDatedAmounts({
        rows: monthRows.get(month.month) ?? [],
        reportingCurrency: scope.reportingCurrency,
        rates: closingRates
      });
      const previous = monthlyConverted.get(month.month);
      const monthAmount =
        conversion.available &&
        !revenueCapExceeded &&
        (scopeRevenueRows.length > 0 || statement.collectedSummary.recordedPaymentCount === 0)
          ? convertedMonth.amount
          : null;
      if (previous === null || monthAmount === null) {
        monthlyConverted.set(month.month, null);
      } else {
        monthlyConverted.set(month.month, (previous ?? 0) + monthAmount);
      }
    }

    if (options?.includeLedger) {
      revenueLedger.push(...scopeRevenueRows);
      expenseLedger.push(...(await loadAllExpenseRows(ledger, filters)));
    }
  }

  const reportingCurrencies = [...new Set(scopes.map((scope) => scope.reportingCurrency))];
  const reportingCurrency =
    reportingCurrencies.length === 1 ? reportingCurrencies[0]! : reportingCurrencies.join(" / ") || "USD";
  return {
    from,
    to,
    reportingCurrency,
    scopes,
    statement: mergeStatements(statements, {
      organizationId: scopes[0]?.organizationId ?? "",
      from,
      to
    }),
    reportingConversion: mergeReportingConversions(conversions, reportingCurrency, from, to),
    collectedByPropertyId,
    expensesByPropertyId,
    monthlyCollected: [...monthlyMap.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([month, totals]) => ({ month, totals })),
    monthlyCollectedConverted: [...monthlyConverted.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([month, amount]) => ({ month, amount })),
    propertyCollectedConverted,
    revenueLedger,
    expenseLedger
  };
}
