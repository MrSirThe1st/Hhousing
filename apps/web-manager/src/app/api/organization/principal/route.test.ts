import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  extractAuthSessionFromCookiesMock,
  isAccountOwnerMock
} = vi.hoisted(() => ({
  extractAuthSessionFromCookiesMock: vi.fn(),
  isAccountOwnerMock: vi.fn()
}));

vi.mock("../../../../auth/session-adapter", () => ({
  extractAuthSessionFromCookies: extractAuthSessionFromCookiesMock
}));

vi.mock("../../../../lib/operator-context", () => ({
  isAccountOwner: isAccountOwnerMock
}));

vi.mock("../../shared", async () => {
  const actual = await vi.importActual<typeof import("../../shared")>("../../shared");
  return {
    ...actual,
    createAuthRepo: () => ({ getMembershipByUserAndOrg: vi.fn() }),
    createRepositoryFromEnv: () => ({ success: true, data: {} })
  };
});

import { POST } from "./route";

describe("POST /api/organization/principal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    extractAuthSessionFromCookiesMock.mockResolvedValue({
      userId: "user-1",
      role: "operator",
      organizationId: "org-1",
      memberships: [{ id: "mem-1", organizationId: "org-1", role: "operator" }]
    });
  });

  it("denies principal transfer for a non-principal operator", async () => {
    isAccountOwnerMock.mockResolvedValue(false);

    const response = await POST(
      new Request("http://localhost/api/organization/principal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: "user-2" })
      })
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toMatch(/principal/i);
  });
});
