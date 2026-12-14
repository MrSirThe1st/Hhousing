import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getUserMock,
  createOperatorAccountMock,
  getRequestBrandResolutionMock,
  captureServerEventMock
} = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  createOperatorAccountMock: vi.fn(),
  getRequestBrandResolutionMock: vi.fn(),
  captureServerEventMock: vi.fn()
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [],
    set: vi.fn()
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
  })
}));

vi.mock("../../../../lib/brand/resolve-request-brand", () => ({
  getRequestBrandResolution: getRequestBrandResolutionMock,
  isHarakaDirectBrand: (brand: { slug: string }) => brand.slug === "haraka"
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
    getUserMock.mockResolvedValue({ data: { user: { id: "user_1" } } });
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

  it("blocks self-serve on reseller host with RESELLER_HOST_SELF_SERVE_DISABLED", async () => {
    getRequestBrandResolutionMock.mockResolvedValue({
      success: true,
      brand: {
        id: "brand_orbit_synthetic",
        slug: "orbit-synthetic",
        displayName: "Orbit (Synthetic)"
      },
      host: null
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
