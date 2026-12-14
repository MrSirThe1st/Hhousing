import type {
  LedgerPostMapping,
  MapPaymentKindToLedgerPostInput
} from "./ledger.types";

/**
 * Maps a payment lifecycle event to a single ledger post instruction.
 *
 * Callers invoke once per event:
 * - create (non-deposit) → charge on tenant_receivable
 * - create (deposit, status=paid) → deposit_received liability
 * - create (deposit, pending/overdue) → null (wait for mark_paid)
 * - mark_paid (non-deposit) → tenant_payment credit
 * - mark_paid (deposit) → deposit_received liability (covers pending→paid)
 *
 * Deposit is NEVER mapped to charge/revenue.
 */
export function mapPaymentKindToLedgerPost(
  input: MapPaymentKindToLedgerPostInput
): LedgerPostMapping | null {
  if (input.status === "cancelled") {
    return null;
  }

  if (input.paymentKind === "deposit") {
    return mapDepositPost(input.trigger, input.status);
  }

  if (input.trigger === "create") {
    return mapOperationalCharge(input.paymentKind);
  }

  if (input.trigger === "mark_paid") {
    return {
      entryType: "payment",
      categoryCode: "tenant_payment",
      accountCode: "tenant_receivable",
      direction: "credit"
    };
  }

  return null;
}

function mapDepositPost(
  trigger: MapPaymentKindToLedgerPostInput["trigger"],
  status: MapPaymentKindToLedgerPostInput["status"]
): LedgerPostMapping | null {
  const depositReceived: LedgerPostMapping = {
    entryType: "liability_movement",
    categoryCode: "deposit_received",
    accountCode: "deposit_liability",
    direction: "credit"
  };

  if (trigger === "create") {
    // Post liability on create only when already collected; pending waits for mark_paid.
    return status === "paid" ? depositReceived : null;
  }

  if (trigger === "mark_paid") {
    return depositReceived;
  }

  return null;
}

function mapOperationalCharge(
  paymentKind: Exclude<MapPaymentKindToLedgerPostInput["paymentKind"], "deposit">
): LedgerPostMapping {
  switch (paymentKind) {
    case "rent":
      return {
        entryType: "charge",
        categoryCode: "rent_charge",
        accountCode: "tenant_receivable",
        direction: "debit"
      };
    case "prorated_rent":
      return {
        entryType: "charge",
        categoryCode: "prorated_rent_charge",
        accountCode: "tenant_receivable",
        direction: "debit"
      };
    case "fee":
    case "other":
      return {
        entryType: "charge",
        categoryCode: "fee_charge",
        accountCode: "tenant_receivable",
        direction: "debit"
      };
  }
}
