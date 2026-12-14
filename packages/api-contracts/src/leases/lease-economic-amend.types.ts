import type { Lease, LeaseEconomicTerm } from "@hhousing/domain";

export interface AmendLeaseEconomicsInput {
  organizationId: string;
  leaseId: string;
  /** YYYY-MM-DD — first day the new rent applies. */
  effectiveDate: string;
  monthlyRentAmount: number;
  note?: string | null;
}

export interface AmendLeaseEconomicsOutput {
  term: LeaseEconomicTerm;
  lease: Lease;
  /**
   * Documented choice (NHO-34): `leases.monthly_rent_amount` is always set to the
   * latest term by effective_date for forward billing; history remains in lease_economic_terms.
   */
  monthlyRentPolicy: "latest_term_by_effective_date";
}
