import { describe, expect, it } from "vitest";
import type { ResellerAdminAuthSession } from "@hhousing/api-contracts";
import { requireOperatorSession, requireResellerAdminSession } from "./shared";

const resellerSession: ResellerAdminAuthSession = {
  userId: "user_1",
  role: "reseller_admin",
  organizationId: null,
  resellerId: "reseller_nhood_synthetic",
  brandId: "brand_orbit_synthetic",
  capabilities: { canOwnProperties: false },
  memberships: []
};

describe("requireResellerAdminSession", () => {
  it("rejects reseller_admin session without a resolved request brand", () => {
    const result = requireResellerAdminSession(resellerSession);
    expect(result.success).toBe(false);
  });

  it("rejects when request brand does not match", () => {
    const result = requireResellerAdminSession(resellerSession, {
      requestBrandId: "brand_haraka"
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.code).toBe("FORBIDDEN");
    }
  });

  it("accepts when request brand matches", () => {
    const result = requireResellerAdminSession(resellerSession, {
      requestBrandId: "brand_orbit_synthetic"
    });
    expect(result.success).toBe(true);
  });
});

describe("requireOperatorSession with reseller_admin", () => {
  it("forbids reseller_admin from operator APIs", () => {
    const result = requireOperatorSession(resellerSession);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.code).toBe("FORBIDDEN");
    }
  });
});
