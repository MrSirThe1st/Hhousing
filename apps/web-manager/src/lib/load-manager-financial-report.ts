import type { MembershipAuthSession } from "@hhousing/api-contracts";
import {
  consolidateStatementReportingCurrency,
  loadFinancialStatement,
  type LedgerReportFilters,
  type LoadedFinancialStatement
} from "@hhousing/data-access";
import type { ReportingCurrencyConversion } from "@hhousing/domain";
import type { ExpenseCategory } from "@hhousing/domain";
import { createExchangeRateRepo, createFinanceLedgerRepo, createRepositoryFromEnv } from "../app/api/shared";
import { normalizeFinanceFilters } from "./finance-reporting";
import type {
  ExpenseLedgerEntry,
  FinanceFilters,
  FinanceOwnerOption,
  FinancePropertyOption,
  RevenueLedgerEntry
} from "./finance-reporting.types";
import {
  FINANCE_EXPORT_MAX_PAGES,
  FINANCE_EXPORT_PAGE_LIMIT,
  FinanceExportCapError
} from "./finance-export-cap";

function asExpenseCategory(value: string | null): ExpenseCategory {
  return (value ?? "other") as ExpenseCategory;
}

function mapRevenueRow(row: {
  paymentId: string | null;
  publicId: string;
  propertyId: string | null;
  propertyName: string;
  unitNumber: string;
  tenantName: string;
  paidDate: string;
  dueDate: string;
  paymentKind: RevenueLedgerEntry["paymentKind"];
  currencyCode: string;
  amount: number;
  note: string | null;
  originalAmount: number | null;
  originalCurrencyCode: string | null;
  appliedRate: number | null;
  exchangeRateId: string | null;
  convertedAmount: number | null;
  rateSelectedAtIso: string | null;
  invoiceRemainingAmount: number | null;
  invoiceCurrencyCode: string | null;
}): RevenueLedgerEntry {
  return {
    paymentId: row.paymentId ?? row.publicId,
    propertyId: row.propertyId,
    propertyName: row.propertyName,
    unitNumber: row.unitNumber,
    tenantName: row.tenantName,
    paidDate: row.paidDate,
    dueDate: row.dueDate,
    paymentKind: row.paymentKind,
    currencyCode: row.currencyCode,
    amount: row.amount,
    note: row.note,
    originalAmount: row.originalAmount,
    originalCurrencyCode: row.originalCurrencyCode,
    appliedRate: row.appliedRate,
    exchangeRateId: row.exchangeRateId,
    convertedAmount: row.convertedAmount,
    rateSelectedAtIso: row.rateSelectedAtIso,
    invoiceRemainingAmount: row.invoiceRemainingAmount,
    invoiceCurrencyCode: row.invoiceCurrencyCode,
    fxMismatch:
      Boolean(row.originalCurrencyCode) &&
      row.originalCurrencyCode !== row.currencyCode &&
      row.appliedRate === null
  };
}

export interface ManagerFinancialReport {
  filters: FinanceFilters;
  propertyOptions: FinancePropertyOption[];
  ownerOptions: FinanceOwnerOption[];
  reportingCurrency: string;
  statement: LoadedFinancialStatement;
  reportingConversion: ReportingCurrencyConversion;
  ledgerFilters: LedgerReportFilters;
  revenueLedger: RevenueLedgerEntry[];
  expenseLedger: ExpenseLedgerEntry[];
  revenueNextCursor: string | null;
  expenseNextCursor: string | null;
}

async function resolveOwnerPropertyIds(
  organizationId: string,
  ownerId: string | null
): Promise<string[] | null> {
  if (!ownerId) {
    return null;
  }

  const propertyRepo = createRepositoryFromEnv();
  if (!propertyRepo.success) {
    throw new Error(propertyRepo.error);
  }

  const owner = await propertyRepo.data.getOwnerById(ownerId, organizationId);
  if (!owner) {
    return [];
  }

  const properties = await propertyRepo.data.listPropertiesWithUnits(organizationId, { ownerId });
  return properties.map((item) => item.property.id);
}

export async function resolveManagerLedgerFilters(
  session: MembershipAuthSession,
  filters: FinanceFilters
): Promise<{
  ledgerFilters: LedgerReportFilters;
  propertyOptions: FinancePropertyOption[];
  ownerOptions: FinanceOwnerOption[];
  reportingCurrency: string;
}> {
  const propertyRepo = createRepositoryFromEnv();
  if (!propertyRepo.success) {
    throw new Error(propertyRepo.error);
  }

  const [organization, propertyOptions, owners, ownerPropertyIds] = await Promise.all([
    propertyRepo.data.getOrganizationById(session.organizationId),
    propertyRepo.data.listPropertyOptions(session.organizationId),
    propertyRepo.data.listOwners(session.organizationId),
    resolveOwnerPropertyIds(session.organizationId, filters.ownerId)
  ]);

  let propertyIds: readonly string[] | null = ownerPropertyIds;
  if (filters.propertyId && ownerPropertyIds) {
    propertyIds = ownerPropertyIds.includes(filters.propertyId) ? [filters.propertyId] : [];
  }

  const ownerScoped = filters.ownerId !== null;
  const ledgerFilters: LedgerReportFilters = {
    organizationId: session.organizationId,
    from: filters.from,
    to: filters.to,
    propertyId: ownerScoped ? null : filters.propertyId,
    propertyIds,
    includeOrgGeneralExpenses: !ownerScoped
  };

  const scopedPropertyOptions =
    ownerPropertyIds === null
      ? propertyOptions
      : propertyOptions.filter((property) => ownerPropertyIds.includes(property.id));

  return {
    ledgerFilters,
    propertyOptions: scopedPropertyOptions,
    ownerOptions: owners
      .map((owner) => ({ id: owner.id, name: owner.name }))
      .sort((left, right) => left.name.localeCompare(right.name, "fr")),
    reportingCurrency: organization?.reportingCurrency?.trim() || "USD"
  };
}

async function loadAllPages<T>(
  section: string,
  loadPage: (cursor: string | null) => Promise<{ rows: T[]; nextCursor: string | null }>
): Promise<T[]> {
  const rows: T[] = [];
  let cursor: string | null = null;
  for (let pageIndex = 0; pageIndex < FINANCE_EXPORT_MAX_PAGES; pageIndex += 1) {
    const page = await loadPage(cursor);
    rows.push(...page.rows);
    cursor = page.nextCursor;
    if (!cursor) {
      return rows;
    }
  }
  throw new FinanceExportCapError(section);
}

export async function loadManagerFinancialReport(
  session: MembershipAuthSession,
  searchParams: Record<string, string | string[] | undefined> | undefined,
  options?: { includeLedger?: boolean; cursor?: string | null }
): Promise<ManagerFinancialReport> {
  const filters = normalizeFinanceFilters(searchParams);
  const ledger = createFinanceLedgerRepo();
  const scope = await resolveManagerLedgerFilters(session, filters);
  const statement = await loadFinancialStatement(ledger, scope.ledgerFilters);
  const reportingConversion = await consolidateStatementReportingCurrency(
    statement,
    scope.reportingCurrency,
    createExchangeRateRepo(),
    ledger
  );

  let revenueLedger: RevenueLedgerEntry[] = [];
  let expenseLedger: ExpenseLedgerEntry[] = [];
  let revenueNextCursor: string | null = null;
  let expenseNextCursor: string | null = null;

  if (options?.includeLedger) {
    if (options.cursor !== undefined) {
      const [revenuePage, expensePage] = await Promise.all([
        ledger.listRevenueLedgerPage({
          ...scope.ledgerFilters,
          limit: FINANCE_EXPORT_PAGE_LIMIT,
          cursor: options.cursor
        }),
        ledger.listExpenseLedgerPage({
          ...scope.ledgerFilters,
          limit: FINANCE_EXPORT_PAGE_LIMIT,
          cursor: options.cursor
        })
      ]);
      revenueLedger = revenuePage.rows.map(mapRevenueRow);
      expenseLedger = expensePage.rows.map((row) => ({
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
      }));
      revenueNextCursor = revenuePage.nextCursor;
      expenseNextCursor = expensePage.nextCursor;
    } else {
      const [revenueRows, expenseRows] = await Promise.all([
        loadAllPages("revenus", async (cursor) => {
          const page = await ledger.listRevenueLedgerPage({
            ...scope.ledgerFilters,
            limit: FINANCE_EXPORT_PAGE_LIMIT,
            cursor
          });
          return { rows: page.rows.map(mapRevenueRow), nextCursor: page.nextCursor };
        }),
        loadAllPages("depenses", async (cursor) => {
          const page = await ledger.listExpenseLedgerPage({
            ...scope.ledgerFilters,
            limit: FINANCE_EXPORT_PAGE_LIMIT,
            cursor
          });
          return {
            rows: page.rows.map((row) => ({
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
            })),
            nextCursor: page.nextCursor
          };
        })
      ]);
      revenueLedger = revenueRows;
      expenseLedger = expenseRows;
    }
  }

  return {
    filters,
    propertyOptions: scope.propertyOptions,
    ownerOptions: scope.ownerOptions,
    reportingCurrency: scope.reportingCurrency,
    statement,
    reportingConversion,
    ledgerFilters: scope.ledgerFilters,
    revenueLedger,
    expenseLedger,
    revenueNextCursor,
    expenseNextCursor
  };
}

export { mapRevenueRow };
