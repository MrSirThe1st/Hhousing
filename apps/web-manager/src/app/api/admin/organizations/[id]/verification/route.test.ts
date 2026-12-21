import { beforeEach, describe, expect, it, vi } from "vitest";

const { extractAuthSessionFromCookiesMock } = vi.hoisted(() => ({
  extractAuthSessionFromCookiesMock: vi.fn()
}));

vi.mock("../../../../../../auth/session-adapter", () => ({
  extractAuthSessionFromCookies: extractAuthSessionFromCookiesMock
}));

import { PATCH } from "./route";

describe("PATCH /api/admin/organizations/[id]/verification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("denies verification changes for a customer operator", async () => {
    extractAuthSessionFromCookiesMock.mockResolvedValue({
      userId: "user-1",
      role: "operator",
      organizationId: "org-1",
      memberships: [{ id: "mem-1", organizationId: "org-1", role: "operator" }]
    });

    const response = await PATCH(
      new Request("http://localhost/api/admin/organizations/org-1/verification", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ verificationStatus: "verified" })
      }),
      { params: Promise.resolve({ id: "org-1" }) }
    );

    expect(response.status).toBe(403);
  });

  it("denies verification changes for a reseller administrator", async () => {
    extractAuthSessionFromCookiesMock.mockResolvedValue({
      userId: "reseller-1",
      role: "reseller_admin",
      resellerId: "reseller-nhood"
    });

    const response = await PATCH(
      new Request("http://localhost/api/admin/organizations/org-1/verification", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ verificationStatus: "verified" })
      }),
      { params: Promise.resolve({ id: "org-1" }) }
    );

    expect(response.status).toBe(403);
  });
});
