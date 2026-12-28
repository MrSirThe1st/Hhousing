import { expect, it, vi } from "vitest";
import { POST } from "./route";

const requestReset = vi.hoisted(() => vi.fn());
vi.mock("../../../../../api/tenants/tenant-password-reset", () => ({ requestTenantPasswordReset: requestReset }));
vi.mock("../../../shared", () => ({
  parseJsonBody: (request: Request) => request.json(),
  createTenantLeaseRepo: () => ({}),
  jsonResponse: (status: number, body: unknown) => Response.json(body, { status })
}));

it.each(["en", "fr", "", "en&next=https://other.example", "../login"])("keeps recovery on the tenant route with language %s", async lang => {
  requestReset.mockResolvedValueOnce({ status: 200, body: { success: true } });
  await POST(new Request("https://example.org/api/mobile/auth/forgot-password?lang=" + encodeURIComponent(lang), {
    method: "POST", body: JSON.stringify({ email: "test@example.org" })
  }));
  const callback = new URL(requestReset.mock.calls.at(-1)?.[1].redirectTo);
  expect(callback.pathname).toBe("/auth/callback");
  expect(callback.searchParams.get("next")).toBe("/tenant/reset-password" + (["fr", "en"].includes(lang) ? "?lang=" + lang : ""));
});
