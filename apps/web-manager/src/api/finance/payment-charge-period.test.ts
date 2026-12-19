import { describe, expect, it } from "vitest";
import { paymentChargePeriod } from "./finance-write-transaction";

describe("paymentChargePeriod", () => {
  it("uses the due-date month when a manual payment has no charge period", () => {
    expect(paymentChargePeriod({ chargePeriod: null, dueDate: "2026-12-05" })).toBe("2026-12");
  });

  it("keeps an explicit charge period", () => {
    expect(paymentChargePeriod({ chargePeriod: "2026-01", dueDate: "2026-12-05" })).toBe("2026-01");
  });
});
