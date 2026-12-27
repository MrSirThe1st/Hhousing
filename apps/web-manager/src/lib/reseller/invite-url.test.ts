import { describe, expect, it } from "vitest";
import type { BrandHost } from "@hhousing/domain";
import {
  brandHostToInviteOrigin,
  currentBrandHostEnvironment,
  resolveResellerStaffInviteBaseUrl,
  selectTrustedResellerHost
} from "./invite-url";

function host(overrides: Partial<BrandHost> = {}): BrandHost {
  return {
    id: "host_1",
    brandId: "brand_orbit",
    hostname: "orbit-demo.harakaproperty.com",
    environment: "production",
    isPrimary: true,
    resellerId: "reseller_nhood",
    createdAtIso: "2026-12-14T00:00:00.000Z",
    ...overrides
  };
}

describe("reseller staff invite host", () => {
  it("selects the reseller-attributed host for the current environment", () => {
    const selected = selectTrustedResellerHost(
      [
        host({ id: "other", resellerId: "reseller_sibling", hostname: "sibling.example" }),
        host({ id: "shared", resellerId: null, hostname: "shared.example", isPrimary: true }),
        host()
      ],
      "reseller_nhood",
      "production"
    );
    expect(selected?.hostname).toBe("orbit-demo.harakaproperty.com");
  });

  it("does not fall back to another reseller host on a shared brand", () => {
    const selected = selectTrustedResellerHost(
      [host({ resellerId: "reseller_sibling", hostname: "sibling.example" })],
      "reseller_nhood",
      "production"
    );
    expect(selected).toBeNull();
  });

  it("builds https origins from configured hosts and local http origins without trusting request headers", async () => {
    expect(currentBrandHostEnvironment({ VERCEL_ENV: "production" })).toBe("production");
    expect(brandHostToInviteOrigin("orbit-demo.harakaproperty.com")).toBe(
      "https://orbit-demo.harakaproperty.com"
    );
    expect(
      brandHostToInviteOrigin("orbit.localhost", { PORT: "3010" })
    ).toBe("http://orbit.localhost:3010");

    const url = await resolveResellerStaffInviteBaseUrl({
      brandId: "brand_orbit",
      resellerId: "reseller_nhood",
      env: { VERCEL_ENV: "production" },
      repository: {
        listBrandHosts: async () => [host()]
      }
    });
    expect(url).toBe("https://orbit-demo.harakaproperty.com/activate-reseller-admin");
  });
});
