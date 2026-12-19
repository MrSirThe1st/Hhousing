import { createExpenseRepo, createFinanceLedgerRepo, createRepositoryFromEnv } from "../app/api/shared";
import { resolveManagerLedgerFilters } from "./load-manager-financial-report";
import type { MembershipAuthSession } from "@hhousing/api-contracts";
import type { ExpenseCategory } from "@hhousing/domain";
import type {
  CurrencyTotal,
  ExpenseDataset,
  ExpenseLedgerEntry,
  FinanceFilters,
  FinanceMonthlyBucket,
  FinanceOwnerOption,
  FinancePropertyOption,
  PropertyExpenseSummary
} from "./finance-reporting.types";
import { normalizeFinanceFilters } from "./finance-reporting";

const PAGE_LIMIT = 50;

function formatMonthLabel(month: string): string {
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1;

  return new Intl.DateTimeFormat("fr-FR", {
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, monthIndex, 1)));
}

function asExpenseCategory(value: string | null): ExpenseCategory {
  return (value ?? "other") as ExpenseCategory;
}

export type ExpensesPageData = ExpenseDataset & {
  nextCursor: string | null;
  ownerOptions: FinanceOwnerOption[];
  editingExpense: ExpenseLedgerEntry | null;
  ledgerEmpty: boolean;
};

/**
 * Ledger-primary expenses page loader — money totals from finance_ledger_entries.
 * Editing still loads the operational expense row.
 */
export async function loadExpensesPageData(
  session: MembershipAuthSession,
  searchParams: Record<string, string | string[] | undefined> | undefined
): Promise<ExpensesPageData> {
  const filters = normalizeFinanceFilters(searchParams);
  const cursorValue = searchParams?.cursor;
  const cursor = typeof cursorValue === "string" && cursorValue.length > 0 ? cursorValue : null;
  const editExpenseId =
    typeof searchParams?.editExpenseId === "string" ? searchParams.editExpenseId : null;

  const ledger = createFinanceLedgerRepo();
  const expenseRepo = createExpenseRepo();
  const propertyRepo = createRepositoryFromEnv();
  if (!propertyRepo.success) {
    throw new Error(propertyRepo.error);
  }

  const scope = await resolveManagerLedgerFilters(session, filters);
  const financeFilters = scope.ledgerFilters;

  const propertyUnitOptions = await propertyRepo.data.listPropertyUnitOptions(session.organizationId);
  const [summary, page] = await Promise.all([
    ledger.sumOperatingExpenses(financeFilters),
    ledger.listExpenseLedgerPage({
      ...financeFilters,
      limit: PAGE_LIMIT,
      cursor
    })
  ]);
  const editingExpenseRecord = editExpenseId
    ? await expenseRepo.getExpenseById(editExpenseId, session.organizationId)
    : null;

  const ledgerRows: ExpenseLedgerEntry[] = page.rows.map((row) => ({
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

  const expenseTotals: CurrencyTotal[] = summary.totals;
  const propertyExpenses: PropertyExpenseSummary[] = summary.propertyExpenses.map((item) => ({
    propertyId: item.propertyId,
    propertyName: item.propertyName,
    expenseCount: item.entryCount,
    totals: item.totals
  }));
  const monthlyExpenses: FinanceMonthlyBucket[] = summary.monthlyExpenses.map((item) => ({
    month: item.month,
    label: formatMonthLabel(item.month),
    totals: item.totals
  }));

  const typedPropertyOptions: FinancePropertyOption[] = scope.propertyOptions;

  let editingExpense: ExpenseLedgerEntry | null = null;
  if (editingExpenseRecord) {
    const propertyName =
      scope.propertyOptions.find((item) => item.id === editingExpenseRecord.propertyId)?.name ??
      "Organisation générale";
    const unitLabel =
      propertyUnitOptions
        .flatMap((item) => item.units.map((unit) => ({ ...unit, propertyId: item.propertyId })))
        .find((unit) => unit.id === editingExpenseRecord.unitId)?.label ?? null;

    editingExpense = {
      expenseId: editingExpenseRecord.id,
      propertyId: editingExpenseRecord.propertyId,
      propertyName,
      unitId: editingExpenseRecord.unitId,
      unitLabel,
      title: editingExpenseRecord.title,
      category: editingExpenseRecord.category,
      vendorName: editingExpenseRecord.vendorName,
      payeeName: editingExpenseRecord.payeeName,
      expenseDate: editingExpenseRecord.expenseDate,
      currencyCode: editingExpenseRecord.currencyCode,
      amount: editingExpenseRecord.amount,
      note: editingExpenseRecord.note
    };
  }

  return {
    filters,
    propertyOptions: typedPropertyOptions,
    ownerOptions: scope.ownerOptions,
    propertyUnitOptions,
    expenseTotals,
    monthlyExpenses,
    propertyExpenses,
    ledger: ledgerRows,
    recordedExpenseCount: summary.recordedExpenseCount,
    nextCursor: page.nextCursor,
    editingExpense,
    ledgerEmpty: summary.recordedExpenseCount === 0
  };
}

export type { FinanceFilters };
