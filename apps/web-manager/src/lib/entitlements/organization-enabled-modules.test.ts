import { describe, expect, it } from "vitest";
import type { CoreModuleKey } from "@hhousing/domain";
import { isDashboardNavHrefEntitled } from "./core-module-coverage";

describe("isDashboardNavHrefEntitled", () => {
  it("shows all when enabled set is null", () => {
    expect(isDashboardNavHrefEntitled("/dashboard/payments", null)).toBe(true);
  });

  it("hides Core-mapped hrefs when module disabled", () => {
    const enabled = new Set<CoreModuleKey>(["portfolio"]);
    expect(isDashboardNavHrefEntitled("/dashboard/payments", enabled)).toBe(false);
    expect(isDashboardNavHrefEntitled("/dashboard/properties", enabled)).toBe(true);
  });

  it("never hides Haraka SaaS billing by Core modules", () => {
    const enabled = new Set<CoreModuleKey>(["portfolio"]);
    expect(isDashboardNavHrefEntitled("/dashboard/billing", enabled)).toBe(true);
  });
});
