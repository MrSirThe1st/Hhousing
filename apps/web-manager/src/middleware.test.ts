import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { getUserMock, fromMock, selectMock } = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  fromMock: vi.fn(),
  selectMock: vi.fn()
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: getUserMock
    },
    from: fromMock
  }))
}));

import { middleware } from "./middleware";

describe("middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    fromMock.mockImplementation((table: string) => {
      if (table === "owner_portal_accesses") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue({ data: [{ id: "access_1" }] })
              })
            })
          })
        };
      }

      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue({ data: [{ id: "membership_1" }] })
          })
        })
      };
    });
  });

  it("redirects unauthenticated dashboard access to login", async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });

    const request = new NextRequest("http://localhost/dashboard");
    const response = await middleware(request);

    expect(response.headers.get("location")).toBe("http://localhost/login");
  });

  it("redirects unauthenticated finance print to login", async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });

    const request = new NextRequest("http://localhost/reports/finance/print");
    const response = await middleware(request);

    expect(response.headers.get("location")).toBe("http://localhost/login");
  });

  it("redirects unauthenticated owner statement print to login", async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });

    const request = new NextRequest("http://localhost/owner-portal/reports/print");
    const response = await middleware(request);

    expect(response.headers.get("location")).toBe("http://localhost/login");
  });

  it("redirects authenticated login access to dashboard", async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: "usr_1" } } });

    const request = new NextRequest("http://localhost/login");
    const response = await middleware(request);

    expect(response.headers.get("location")).toBe("http://localhost/dashboard");
  });

  it("redirects authenticated owner-only login access to owner portal dashboard", async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: "usr_owner" } } });

    fromMock.mockImplementation((table: string) => {
      if (table === "organization_memberships") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue({ data: [] })
            })
          })
        };
      }

      if (table === "owner_portal_accesses") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue({ data: [{ id: "access_1" }] })
              })
            })
          })
        };
      }

      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue({ data: [] })
          })
        })
      };
    });

    const request = new NextRequest("http://localhost/login");
    const response = await middleware(request);

    expect(response.headers.get("location")).toBe("http://localhost/owner-portal/dashboard");
  });
});

describe("middleware maintenance bearer bypass", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-test-key";

    getUserMock.mockImplementation(async (token?: string) => {
      if (!token) {
        return { data: { user: null }, error: null };
      }
      if (token === "bypass-token") {
        return { data: { user: { id: "usr_bypass" } }, error: null };
      }
      if (token === "tenant-token") {
        return { data: { user: { id: "usr_tenant" } }, error: null };
      }
      return { data: { user: null }, error: { message: "invalid" } };
    });

    fromMock.mockImplementation((table: string) => {
      if (table === "public_maintenance_global") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { global_maintenance_enabled: true, global_maintenance_message_fr: "Maintenance" },
                error: null
              })
            })
          })
        };
      }
      if (table === "public_brand_maintenance") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null })
            })
          })
        };
      }
      if (table === "platform_admins") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue({ data: [] })
              })
            })
          })
        };
      }
      if (table === "maintenance_bypass_users") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockImplementation((_column: string, userId: string) => ({
              limit: vi.fn().mockResolvedValue({
                data: userId === "usr_bypass" ? [{ user_id: userId }] : []
              })
            }))
          })
        };
      }
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue({ data: [] })
          })
        })
      };
    });
  });

  it("keeps an ordinary mobile bearer user behind maintenance", async () => {
    const request = new NextRequest("http://localhost/api/mobile/maintenance", {
      method: "POST",
      headers: { authorization: "Bearer tenant-token" }
    });
    const response = await middleware(request);
    expect(response.status).toBe(503);
  });

  it("rejects an invalid mobile bearer token during maintenance", async () => {
    const request = new NextRequest("http://localhost/api/mobile/maintenance", {
      method: "POST",
      headers: { authorization: "Bearer forged-token" }
    });
    const response = await middleware(request);
    expect(response.status).toBe(503);
  });

  it("lets a validated bypass bearer user reach the mobile route", async () => {
    const request = new NextRequest("http://localhost/api/mobile/maintenance", {
      method: "POST",
      headers: { authorization: "Bearer bypass-token" }
    });
    const response = await middleware(request);
    expect(response.status).toBe(200);
  });

  it("does not let a mobile bearer token open the dashboard", async () => {
    const request = new NextRequest("http://localhost/dashboard", {
      headers: { authorization: "Bearer bypass-token" }
    });
    const response = await middleware(request);
    expect(response.headers.get("x-middleware-rewrite")).toContain("/maintenance");
    expect(response.headers.get("location")).toBeNull();
  });
});