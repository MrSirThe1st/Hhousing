import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  extractAuthSessionFromCookiesMock,
  getOrganizationByIdMock,
  getRequestBrandResolutionMock,
  getOrganizationSubscriptionMock,
  writeSelectedOrganizationIdMock
} = vi.hoisted(() => ({
  extractAuthSessionFromCookiesMock: vi.fn(),
  getOrganizationByIdMock: vi.fn(),
  getRequestBrandResolutionMock: vi.fn(),
  getOrganizationSubscriptionMock: vi.fn(),
  writeSelectedOrganizationIdMock: vi.fn()
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [],
    set: () => undefined
  })
}));

vi.mock("../../../../auth/session-adapter", () => ({
  extractAuthSessionFromCookies: extractAuthSessionFromCookiesMock
}));

vi.mock("../../shared", () => ({
  createRepositoryFromEnv: () => ({
    success: true,
    data: { getOrganizationById: getOrganizationByIdMock }
  })
}));

vi.mock("../../../../lib/brand/resolve-request-brand", () => ({
  getRequestBrandResolution: getRequestBrandResolutionMock
}));

vi.mock("../../../../lib/brand/organization-cookie", () => ({
  writeSelectedOrganizationId: writeSelectedOrganizationIdMock
}));

vi.mock("@hhousing/data-access", () => ({
  createBrandResellerRepositoryFromEnv: () => ({
    getOrganizationSubscription: getOrganizationSubscriptionMock
  })
}));

import { POST } from "./route";

function operatorSession() {
  return {
    userId: "user-1",
    role: "operator",
    organizationId: "org-1",
    memberships: [{ id: "mem-1", organizationId: "org-1", role: "operator" }]
  };
}

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/auth/select-organization", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
}

describe("POST /api/auth/select-organization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    extractAuthSessionFromCookiesMock.mockResolvedValue(operatorSession());
    getOrganizationByIdMock.mockResolvedValue({
      id: "org-1",
      status: "active",
      brandId: "brand_haraka",
      resellerId: null
    });
    getRequestBrandResolutionMock.mockResolvedValue({
      success: true,
      brand: { id: "brand_haraka" }
    });
  });

  it("selects an available brand-scoped organization", async () => {
    const response = await POST(jsonRequest({ organizationId: "org-1" }));
    expect(response.status).toBe(200);
    expect(writeSelectedOrganizationIdMock).toHaveBeenCalled();
  });

  it("fails closed when the organization is suspended", async () => {
    getOrganizationByIdMock.mockResolvedValue({
      id: "org-1",
      status: "suspended",
      brandId: "brand_haraka",
      resellerId: null
    });

    const response = await POST(jsonRequest({ organizationId: "org-1" }));
    const body = await response.json();
    expect(response.status).toBe(403);
    expect(body.error).toMatch(/not available/i);
    expect(writeSelectedOrganizationIdMock).not.toHaveBeenCalled();
  });

  it("fails closed when the request host is not allowlisted", async () => {
    getRequestBrandResolutionMock.mockResolvedValue({
      success: false,
      code: "host_not_allowed",
      error: "Host is not allowlisted"
    });

    const response = await POST(jsonRequest({ organizationId: "org-1" }));
    expect(response.status).toBe(403);
    expect(writeSelectedOrganizationIdMock).not.toHaveBeenCalled();
  });

  it("fails closed when the organization brand does not match the request host", async () => {
    getOrganizationByIdMock.mockResolvedValue({
      id: "org-1",
      status: "active",
      brandId: "brand_orbit_synthetic",
      resellerId: "reseller-1"
    });

    const response = await POST(jsonRequest({ organizationId: "org-1" }));
    expect(response.status).toBe(403);
    expect(writeSelectedOrganizationIdMock).not.toHaveBeenCalled();
  });

  it("fails closed when a reseller organization subscription cannot be verified", async () => {
    getOrganizationByIdMock.mockResolvedValue({
      id: "org-1",
      status: "active",
      brandId: "brand_haraka",
      resellerId: "reseller-1"
    });
    getOrganizationSubscriptionMock.mockRejectedValue(new Error("subscription lookup failed"));

    const response = await POST(jsonRequest({ organizationId: "org-1" }));
    const body = await response.json();
    expect(response.status).toBe(403);
    expect(body.error).toMatch(/subscription/i);
    expect(writeSelectedOrganizationIdMock).not.toHaveBeenCalled();
  });
});
