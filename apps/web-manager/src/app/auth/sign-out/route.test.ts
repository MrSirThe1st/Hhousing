import { AuthSessionMissingError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { signOut, deleteCookie } = vi.hoisted(() => ({
  signOut: vi.fn(),
  deleteCookie: vi.fn()
}));

vi.mock("next/headers", () => ({ cookies: async () => ({ delete: deleteCookie }) }));
vi.mock("../../../lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { signOut } })
}));

import { POST } from "./route";

function request(headers: HeadersInit = { "X-Haraka-Auth-Action": "sign-out" }): Request {
  return new Request("https://local.test/auth/sign-out", { method: "POST", headers });
}

describe("account session exit", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    signOut.mockResolvedValue({ error: null });
  });

  it("ends the browser session and clears all workspace selections", async () => {
    expect((await POST(request())).status).toBe(204);
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(deleteCookie.mock.calls.flat()).toEqual([
      "hh_selected_organization_id",
      "hh_workspace_mode",
      "hp_desktop_auth"
    ]);
  });

  it("clears stale selections if the session is already missing", async () => {
    signOut.mockResolvedValue({ error: new AuthSessionMissingError() });
    expect((await POST(request())).status).toBe(204);
    expect(deleteCookie).toHaveBeenCalledTimes(3);
  });

  it("allows retry after a provider failure", async () => {
    signOut.mockResolvedValue({ error: new Error("provider unavailable") });
    expect((await POST(request())).status).toBe(503);
    expect(deleteCookie).not.toHaveBeenCalled();
  });

  it("rejects cross-site and plain form requests", async () => {
    expect((await POST(request({}))).status).toBe(403);
    expect((await POST(request({ "X-Haraka-Auth-Action": "sign-out", "Sec-Fetch-Site": "cross-site" }))).status).toBe(403);
    expect(signOut).not.toHaveBeenCalled();
  });
});
