/**
 * NHO-34: effective-dated lease rent terms.
 * History lives here; `leases.monthly_rent_amount` mirrors the latest term by effective_date
 * for forward billing / ops convenience. Past invoices/payments/ledger are never rewritten.
 */
export interface LeaseEconomicTerm {
  id: string;
  organizationId: string;
  leaseId: string;
  /** YYYY-MM-DD — first day the rent amount applies. */
  effectiveDate: string;
  monthlyRentAmount: number;
  currencyCode: string;
  createdByUserId: string | null;
  createdAtIso: string;
  note: string | null;
}
