import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUser, resolveAuthenticatedAppPath } = vi.hoisted(() => ({
  getUser: vi.fn(),
  resolveAuthenticatedAppPath: vi.fn()
}));

vi.mock("../../../lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser } })
}));
vi.mock("../../../lib/desktop-auth/destination", () => ({ resolveAuthenticatedAppPath }));

import { GET } from "./route";

const request = new Request("https://brand.example/auth/account-destination?userId=someone-else", { headers: { Host: "brand.example" } });

describe("public account destination", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("requires an authenticated account", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: new Error("invalid session") });
    const response = await GET(request);
    expect(response.status).toBe(401);
    expect(resolveAuthenticatedAppPath).not.toHaveBeenCalled();
  });

  it.each(["/account-type", "/dashboard", "/select-workspace", "/owner-portal/dashboard"])(
    "resolves %s for the authenticated account on this brand",
    async (href) => {
      getUser.mockResolvedValue({ data: { user: { id: "authenticated" } }, error: null });
      resolveAuthenticatedAppPath.mockResolvedValue(href);
      const response = await GET(request);
      expect(await response.json()).toEqual({ userId: "authenticated", href });
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(resolveAuthenticatedAppPath).toHaveBeenCalledWith(expect.anything(), "authenticated", "brand.example");
    }
  );
});
