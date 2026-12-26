import type { Invoice, LeaseCreditBalance } from "@hhousing/domain";

export interface InvoiceCurrencySummary {
  currencyCode: string;
  billed: number;
  collected: number;
  outstanding: number;
  creditTotal: number;
  netDue: number;
}

export function summarizeInvoicesByCurrency(
  invoices: readonly Invoice[],
  credits: readonly LeaseCreditBalance[]
): InvoiceCurrencySummary[] {
  const totalsByCurrency = new Map<string, { billed: number; collected: number; outstanding: number }>();
  const visibleLeaseIds = new Set<string>();

  for (const invoice of invoices) {
    visibleLeaseIds.add(invoice.leaseId);
    if (invoice.status === "void") {
      continue;
    }
    const totals = totalsByCurrency.get(invoice.currencyCode) ?? { billed: 0, collected: 0, outstanding: 0 };
    totals.billed += invoice.totalAmount;
    totals.collected += invoice.amountPaid;
    totals.outstanding += Math.max(0, invoice.totalAmount - invoice.amountPaid);
    totalsByCurrency.set(invoice.currencyCode, totals);
  }

  const creditByCurrency = new Map<string, number>();
  for (const credit of credits) {
    if (!visibleLeaseIds.has(credit.leaseId)) {
      continue;
    }
    creditByCurrency.set(
      credit.currencyCode,
      (creditByCurrency.get(credit.currencyCode) ?? 0) + credit.creditAmount
    );
  }

  const currencyCodes = new Set([
    ...totalsByCurrency.keys(),
    ...creditByCurrency.keys()
  ]);

  return [...currencyCodes]
    .sort((left, right) => left.localeCompare(right, "fr"))
    .map((currencyCode) => {
      const totals = totalsByCurrency.get(currencyCode) ?? { billed: 0, collected: 0, outstanding: 0 };
      const creditTotal = creditByCurrency.get(currencyCode) ?? 0;
      return {
        currencyCode,
        ...totals,
        creditTotal,
        netDue: Math.max(0, totals.outstanding - creditTotal)
      };
    });
}

export function formatInvoiceMoney(amount: number, currencyCode: string): string {
  return `${amount.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ${currencyCode}`;
}
