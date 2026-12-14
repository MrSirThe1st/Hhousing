import type { LedgerCategoryCode } from "../finance/ledger.types";
import type { PeriodInvoiceLineType } from "./build-period-invoice-draft";

/**
 * Maps invoice line types to ledger charge categories for issue posts (NHO-30).
 * Deposit lines are liabilities — they must not post as tenant_receivable charges.
 */
export function mapInvoiceLineTypeToLedgerCategory(
  lineType: PeriodInvoiceLineType
): LedgerCategoryCode | null {
  switch (lineType) {
    case "rent":
      return "rent_charge";
    case "prorated_rent":
      return "prorated_rent_charge";
    case "fee":
    case "other":
      return "fee_charge";
    case "penalty":
      return "penalty_charge";
    case "damage":
      return "damage_charge";
    case "cleaning":
      return "cleaning_charge";
    case "deposit":
      return null;
  }
}

export function invoiceChargeSourceId(
  invoiceId: string,
  lineType: PeriodInvoiceLineType,
  sortOrder: number
): string {
  return `${invoiceId}:charge:${lineType}:${sortOrder}`;
}

/** Prefix used to find all invoice-owned charge posts for void/reconcile. */
export function invoiceChargeSourceIdPrefix(invoiceId: string): string {
  return `${invoiceId}:charge`;
}
