import { beforeEach, describe, expect, it, vi } from "vitest";

const { extractAuthSessionFromCookiesMock } = vi.hoisted(() => ({
  extractAuthSessionFromCookiesMock: vi.fn()
}));

vi.mock("../../../../auth/session-adapter", () => ({
  extractAuthSessionFromCookies: extractAuthSessionFromCookiesMock
}));

import { POST } from "./route";

describe("POST /api/admin/principals", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("denies principal designation for a customer operator", async () => {
    extractAuthSessionFromCookiesMock.mockResolvedValue({
      userId: "user-1",
      role: "operator",
      organizationId: "org-1",
      memberships: [{ id: "mem-1", organizationId: "org-1", role: "operator" }]
    });

    const response = await POST(
      new Request("http://localhost/api/admin/principals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scope: "platform", userId: "admin-1" })
      })
    );

    expect(response.status).toBe(403);
  });
});
