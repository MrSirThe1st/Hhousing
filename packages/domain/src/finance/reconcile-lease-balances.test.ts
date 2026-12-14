import { describe, expect, it } from "vitest";
import {
  RECONCILIATION_EPSILON,
  reconcileDepositLiability,
  reconcileLeaseOperationalBalance
} from "./reconcile-lease-balances";

describe("reconcileLeaseOperationalBalance", () => {
  it("matches within epsilon", () => {
    const result = reconcileLeaseOperationalBalance(100, 100.005);
    expect(result.match).toBe(true);
    expect(result.epsilon).toBe(RECONCILIATION_EPSILON);
  });

  it("mismatches beyond epsilon", () => {
    const result = reconcileLeaseOperationalBalance(100, 100.02);
    expect(result.match).toBe(false);
    expect(result.difference).toBe(-0.02);
  });
});

describe("reconcileDepositLiability", () => {
  it("matches equal deposit liability amounts", () => {
    const result = reconcileDepositLiability(1500, 1500);
    expect(result).toEqual({
      match: true,
      operationalAmount: 1500,
      ledgerAmount: 1500,
      difference: 0,
      epsilon: RECONCILIATION_EPSILON
    });
  });

  it("flags deposit liability drift", () => {
    const result = reconcileDepositLiability(1500, 1499.5);
    expect(result.match).toBe(false);
    expect(result.difference).toBe(0.5);
  });
});
