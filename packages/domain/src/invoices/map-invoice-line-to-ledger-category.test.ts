import { describe, expect, it } from "vitest";
import {
  invoiceChargeSourceId,
  mapInvoiceLineTypeToLedgerCategory
} from "./map-invoice-line-to-ledger-category";

describe("mapInvoiceLineTypeToLedgerCategory", () => {
  it("maps receivable line types to charge categories", () => {
    expect(mapInvoiceLineTypeToLedgerCategory("rent")).toBe("rent_charge");
    expect(mapInvoiceLineTypeToLedgerCategory("prorated_rent")).toBe(
      "prorated_rent_charge"
    );
    expect(mapInvoiceLineTypeToLedgerCategory("fee")).toBe("fee_charge");
    expect(mapInvoiceLineTypeToLedgerCategory("penalty")).toBe("penalty_charge");
    expect(mapInvoiceLineTypeToLedgerCategory("damage")).toBe("damage_charge");
    expect(mapInvoiceLineTypeToLedgerCategory("cleaning")).toBe("cleaning_charge");
    expect(mapInvoiceLineTypeToLedgerCategory("other")).toBe("fee_charge");
  });

  it("excludes deposit from receivable charges", () => {
    expect(mapInvoiceLineTypeToLedgerCategory("deposit")).toBeNull();
  });

  it("builds deterministic per-line source ids", () => {
    expect(invoiceChargeSourceId("inv_1", "rent", 0)).toBe("inv_1:charge:rent:0");
    expect(invoiceChargeSourceId("inv_1", "fee", 2)).toBe("inv_1:charge:fee:2");
  });
});
