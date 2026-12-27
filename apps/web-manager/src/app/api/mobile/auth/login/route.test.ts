import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const { resolveSession } = vi.hoisted(() => ({ resolveSession: vi.fn() }));

vi.mock("../../../../../lib/auth/resolve-active-tenant-session", () => ({
  resolveActiveTenantSession: resolveSession
}));

vi.mock("../../../shared", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../../shared")>(),
  createTenantLeaseRepo: () => ({
    findTenantByNormalizedPhone: async () => ({
      id: "pending-tenant",
      authUserId: "pending-user",
      organizationId: "org-1",
      accountStatus: "pending_deletion"
    })
  })
}));

describe("mobile password login during the deletion grace period", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("authenticates the linked identity for recovery without activating the tenant", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://auth.example.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      user: { id: "pending-user" },
      access_token: "access",
      refresh_token: "refresh"
    })));
    resolveSession.mockResolvedValue({ success: true, data: { organizationId: "org-1" } });
    const request = new Request("https://www.harakaproperty.com/api/mobile/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "0990000000", password: "test-password" })
    });
    const response = await POST(request);
    expect(response.status).toBe(200);
    expect(resolveSession).toHaveBeenCalledWith({
      request,
      userId: "pending-user",
      preferredOrganizationId: "org-1",
      allowPendingDeletion: true
    });
  });
});
