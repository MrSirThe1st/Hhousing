import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Brand, BrandHost } from "@hhousing/domain";
import {
  isHarakaDirectBrand,
  readRequestHostname,
  resolveBrandForHostname
} from "./resolve-request-brand";

const harakaBrand: Brand = {
  id: "brand_haraka",
  slug: "haraka",
  displayName: "Haraka Property",
  primaryColor: "#0063FE",
  logoUrl: null,
  logoDarkUrl: null,
  faviconUrl: null,
  supportEmail: "tickets@haraka.p.tawk.email",
  tawkPropertyId: "prop",
  tawkWidgetId: "wid",
  resendFromName: null,
  resendFromEmail: null,
  appBaseUrl: null,
  primaryResellerId: null,
  status: "active",
  createdAtIso: "2026-12-14T00:00:00.000Z",
  updatedAtIso: "2026-12-14T00:00:00.000Z"
};

const orbitBrand: Brand = {
  ...harakaBrand,
  id: "brand_orbit_synthetic",
  slug: "orbit-synthetic",
  displayName: "Orbit (Synthetic)",
  supportEmail: "support-orbit-synthetic@example.invalid"
};

const harakaHost: BrandHost = {
  id: "bh_1",
  brandId: "brand_haraka",
  hostname: "localhost",
  environment: "development",
  isPrimary: false,
  resellerId: null,
  createdAtIso: "2026-12-14T00:00:00.000Z"
};

describe("readRequestHostname", () => {
  it("prefers first x-forwarded-host value over host", () => {
    const headers = new Headers({
      "x-forwarded-host": "orbit.localhost:3010, other.example",
      host: "localhost:3000"
    });
    expect(readRequestHostname(headers)).toBe("orbit.localhost");
  });

  it("falls back to host when x-forwarded-host is absent", () => {
    const headers = new Headers({ host: "www.harakaproperty.com" });
    expect(readRequestHostname(headers)).toBe("www.harakaproperty.com");
  });

  it("returns null when no hostname headers", () => {
    expect(readRequestHostname(new Headers())).toBeNull();
  });
});

describe("isHarakaDirectBrand", () => {
  it("matches slug haraka only", () => {
    expect(isHarakaDirectBrand(harakaBrand)).toBe(true);
    expect(isHarakaDirectBrand(orbitBrand)).toBe(false);
  });
});

describe("resolveBrandForHostname", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns host_not_allowed for unknown hosts (no Haraka fallback)", async () => {
    const repository = {
      getBrandByHostname: vi.fn().mockResolvedValue(null),
      getBrandHostByHostname: vi.fn().mockResolvedValue(null)
    };

    const result = await resolveBrandForHostname("evil.example", {
      repository: repository as never
    });

    expect(result).toEqual({
      success: false,
      code: "host_not_allowed",
      error: "Hostname not allowlisted for any brand: evil.example"
    });
  });

  it("resolves allowlisted host to brand + host row", async () => {
    const repository = {
      getBrandByHostname: vi.fn().mockResolvedValue(harakaBrand),
      getBrandHostByHostname: vi.fn().mockResolvedValue(harakaHost)
    };

    const result = await resolveBrandForHostname("localhost", {
      repository: repository as never
    });

    expect(result).toEqual({
      success: true,
      brand: harakaBrand,
      host: harakaHost
    });
  });

  it("returns brand_inactive when brand status is inactive", async () => {
    const repository = {
      getBrandByHostname: vi.fn().mockResolvedValue({ ...orbitBrand, status: "inactive" }),
      getBrandHostByHostname: vi.fn().mockResolvedValue(null)
    };

    const result = await resolveBrandForHostname("orbit.localhost", {
      repository: repository as never
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.code).toBe("brand_inactive");
    }
  });

  it("returns repository_unavailable when schema is missing", async () => {
    const repository = {
      getBrandByHostname: vi.fn().mockRejectedValue(new Error("BRAND_SCHEMA_UNAVAILABLE")),
      getBrandHostByHostname: vi.fn().mockRejectedValue(new Error("BRAND_SCHEMA_UNAVAILABLE"))
    };

    const result = await resolveBrandForHostname("localhost", {
      repository: repository as never
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.code).toBe("repository_unavailable");
    }
  });

  it("returns hostname_missing when hostname is null", async () => {
    const result = await resolveBrandForHostname(null);
    expect(result).toEqual({
      success: false,
      code: "hostname_missing",
      error: "Request hostname is required for brand resolution"
    });
  });
});
