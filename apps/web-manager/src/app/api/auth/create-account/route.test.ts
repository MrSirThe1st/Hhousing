import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getUserMock,
  createOperatorAccountMock,
  getRequestBrandResolutionMock,
  captureServerEventMock,
  resolveResellerAttributionMock,
  getDefaultPackageForResellerMock,
  createPublicResellerOrganizationMock
} = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  createOperatorAccountMock: vi.fn(),
  getRequestBrandResolutionMock: vi.fn(),
  captureServerEventMock: vi.fn(),
  resolveResellerAttributionMock: vi.fn(),
  getDefaultPackageForResellerMock: vi.fn(),
  createPublicResellerOrganizationMock: vi.fn()
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [],
    set: vi.fn()
  }),
  headers: async () => ({
    get: (key: string) => (key === "host" ? "orbit.localhost" : null)
  })
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: getUserMock
    }
  })
}));

vi.mock("@hhousing/data-access", () => ({
  createAuthRepositoryFromEnv: () => ({
    createOperatorAccount: createOperatorAccountMock
  }),
  createBrandResellerRepositoryFromEnv: () => ({
    resolveResellerAttribution: resolveResellerAttributionMock,
    getDefaultPackageForReseller: getDefaultPackageForResellerMock,
    createPublicResellerOrganization: createPublicResellerOrganizationMock
  })
}));

vi.mock("../../../../lib/brand/resolve-request-brand", () => ({
  getRequestBrandResolution: getRequestBrandResolutionMock,
  isHarakaDirectBrand: (brand: { slug: string }) => brand.slug === "haraka",
  readRequestHostname: () => "orbit.localhost"
}));

vi.mock("../../../../lib/posthog-server", () => ({
  captureServerEvent: captureServerEventMock,
  captureServerException: vi.fn(),
  readPostHogDistinctId: () => "distinct"
}));

import { POST } from "./route";

describe("POST /api/auth/create-account", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUserMock.mockResolvedValue({ data: { user: { id: "user_1", email: "user@example.com" } } });
    createOperatorAccountMock.mockResolvedValue({ organizationId: "org_1" });
  });

  it("allows self-serve on Haraka brand host", async () => {
    getRequestBrandResolutionMock.mockResolvedValue({
      success: true,
      brand: { id: "brand_haraka", slug: "haraka", displayName: "Haraka Property" },
      host: null
    });

    const response = await POST(
      new Request("http://localhost/api/auth/create-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: "Org Test",
          platformExperience: "entreprise"
        })
      })
    );

    expect(response.status).toBe(200);
    expect(createOperatorAccountMock).toHaveBeenCalled();
  });

  it("blocks self-serve on reseller host when invitation_only", async () => {
    getRequestBrandResolutionMock.mockResolvedValue({
      success: true,
      brand: {
        id: "brand_orbit_synthetic",
        slug: "orbit-synthetic",
        displayName: "Orbit (Synthetic)"
      },
      host: null
    });
    resolveResellerAttributionMock.mockResolvedValue({
      brand: { id: "brand_orbit_synthetic" },
      reseller: { id: "reseller_orbit", status: "active", customerRegistrationMode: "invitation_only" }
    });

    const response = await POST(
      new Request("http://orbit.localhost/api/auth/create-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: "Org Test",
          platformExperience: "entreprise"
        })
      })
    );

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.code).toBe("RESELLER_HOST_SELF_SERVE_DISABLED");
    expect(createOperatorAccountMock).not.toHaveBeenCalled();
    expect(createPublicResellerOrganizationMock).not.toHaveBeenCalled();
  });

  it("allows public reseller self-serve when mode is public", async () => {
    getRequestBrandResolutionMock.mockResolvedValue({
      success: true,
      brand: {
        id: "brand_orbit_synthetic",
        slug: "orbit-synthetic",
        displayName: "Orbit (Synthetic)"
      },
      host: null
    });
    resolveResellerAttributionMock.mockResolvedValue({
      brand: { id: "brand_orbit_synthetic" },
      reseller: { id: "reseller_orbit", status: "active", customerRegistrationMode: "public" }
    });
    getDefaultPackageForResellerMock.mockResolvedValue({ id: "pkg_default" });
    createPublicResellerOrganizationMock.mockResolvedValue({ organization: { id: "org_new" } });

    const response = await POST(
      new Request("http://orbit.localhost/api/auth/create-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: "Org Public",
          platformExperience: "entreprise"
        })
      })
    );

    expect(response.status).toBe(200);
    expect(createPublicResellerOrganizationMock).toHaveBeenCalled();
    expect(createOperatorAccountMock).not.toHaveBeenCalled();
  });

  it("fails closed when public reseller has no explicit default package", async () => {
    getRequestBrandResolutionMock.mockResolvedValue({
      success: true,
      brand: {
        id: "brand_orbit_synthetic",
        slug: "orbit-synthetic",
        displayName: "Orbit (Synthetic)"
      },
      host: null
    });
    resolveResellerAttributionMock.mockResolvedValue({
      brand: { id: "brand_orbit_synthetic" },
      reseller: { id: "reseller_orbit", status: "active", customerRegistrationMode: "public" }
    });
    getDefaultPackageForResellerMock.mockResolvedValue(null);

    const response = await POST(
      new Request("http://orbit.localhost/api/auth/create-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: "Org Public",
          platformExperience: "entreprise"
        })
      })
    );

    expect(response.status).toBe(400);
    expect(createPublicResellerOrganizationMock).not.toHaveBeenCalled();
    expect(createOperatorAccountMock).not.toHaveBeenCalled();
  });

  it("blocks self-serve when host is not allowlisted", async () => {
    getRequestBrandResolutionMock.mockResolvedValue({
      success: false,
      code: "host_not_allowed",
      error: "nope"
    });

    const response = await POST(
      new Request("http://evil.example/api/auth/create-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: "Org Test",
          platformExperience: "entreprise"
        })
      })
    );

    expect(response.status).toBe(403);
    expect(createOperatorAccountMock).not.toHaveBeenCalled();
  });
});
