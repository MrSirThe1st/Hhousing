import type { Invoice, LeaseCreditBalance } from "@hhousing/domain";

export interface InvoiceCurrencySummary {
  currencyCode: string;
  outstanding: number;
  creditTotal: number;
  netDue: number;
}

export function summarizeInvoicesByCurrency(
  invoices: readonly Invoice[],
  credits: readonly LeaseCreditBalance[]
): InvoiceCurrencySummary[] {
  const outstandingByCurrency = new Map<string, number>();
  const visibleLeaseIds = new Set<string>();

  for (const invoice of invoices) {
    visibleLeaseIds.add(invoice.leaseId);
    if (invoice.status === "void") {
      continue;
    }
    const remaining = Math.max(0, invoice.totalAmount - invoice.amountPaid);
    outstandingByCurrency.set(
      invoice.currencyCode,
      (outstandingByCurrency.get(invoice.currencyCode) ?? 0) + remaining
    );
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
    ...outstandingByCurrency.keys(),
    ...creditByCurrency.keys()
  ]);

  return [...currencyCodes]
    .sort((left, right) => left.localeCompare(right, "fr"))
    .map((currencyCode) => {
      const outstanding = outstandingByCurrency.get(currencyCode) ?? 0;
      const creditTotal = creditByCurrency.get(currencyCode) ?? 0;
      return {
        currencyCode,
        outstanding,
        creditTotal,
        netDue: Math.max(0, outstanding - creditTotal)
      };
    });
}

export function formatInvoiceMoney(amount: number, currencyCode: string): string {
  return `${amount.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ${currencyCode}`;
}
