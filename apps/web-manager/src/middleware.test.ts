import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { getUserMock, fromMock } = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  fromMock: vi.fn()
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

type WorkspaceMock = {
  memberships?: Array<{ organization_id: string }>;
  organizations?: Array<{ id: string; brand_id: string; status: string }>;
  ownerWorkspaces?: Array<{ organization_id: string }>;
  resellerWorkspaces?: Array<{ reseller_id: string }>;
};

function chainLimit(data: unknown[]) {
  const query = {
    eq: vi.fn(),
    in: vi.fn(),
    limit: vi.fn().mockResolvedValue({ data }),
    maybeSingle: vi.fn().mockResolvedValue({ data: data[0] ?? null, error: null }),
    then: (resolve: (value: { data: unknown[] }) => unknown) => Promise.resolve({ data }).then(resolve)
  };
  query.eq.mockReturnValue(query);
  query.in.mockReturnValue(query);
  return query;
}

function mockWorkspaces(options: WorkspaceMock = {}): void {
  const memberships = options.memberships ?? [{ organization_id: "org_1" }];
  const organizations = options.organizations ?? [{ id: "org_1", brand_id: "brand_haraka", status: "active" }];
  const ownerWorkspaces = options.ownerWorkspaces ?? [];
  const resellerWorkspaces = options.resellerWorkspaces ?? [];

  fromMock.mockImplementation((table: string) => {
    if (table === "public_brand_maintenance") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { brand_id: "brand_haraka", brand_status: "active" },
              error: null
            })
          })
        })
      };
    }
    if (table === "organization_memberships") {
      return { select: vi.fn().mockReturnValue(chainLimit(memberships)) };
    }
    if (table === "organizations") {
      return { select: vi.fn().mockReturnValue(chainLimit(organizations)) };
    }
    if (table === "public_owner_portal_workspaces") {
      return { select: vi.fn().mockReturnValue(chainLimit(ownerWorkspaces)) };
    }
    if (table === "public_reseller_admin_workspaces") {
      return { select: vi.fn().mockReturnValue(chainLimit(resellerWorkspaces)) };
    }
    return { select: vi.fn().mockReturnValue(chainLimit([])) };
  });
}

describe("middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWorkspaces();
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

    const request = new NextRequest("http://localhost/login", {
      headers: { host: "localhost" }
    });
    const response = await middleware(request);

    expect(response.headers.get("location")).toBe("http://localhost/dashboard");
  });

  it("redirects authenticated owner-only login access to owner portal dashboard", async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: "usr_owner" } } });
    mockWorkspaces({
      memberships: [],
      organizations: [],
      ownerWorkspaces: [{ organization_id: "org_1" }]
    });

    const request = new NextRequest("http://localhost/login", {
      headers: { host: "localhost" }
    });
    const response = await middleware(request);

    expect(response.headers.get("location")).toBe("http://localhost/owner-portal/dashboard");
  });

  it("keeps a tenant activation link open even with a signed-in manager", async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: "usr_manager" } } });
    const request = new NextRequest("http://localhost/invite?token=tenant-invitation");
    const response = await middleware(request);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("sends users with two authorized workspaces to the picker", async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: "usr_dual" } } });
    mockWorkspaces({
      ownerWorkspaces: [{ organization_id: "org_1" }]
    });

    const request = new NextRequest("http://localhost/login", {
      headers: { host: "localhost" }
    });
    const response = await middleware(request);

    expect(response.headers.get("location")).toBe("http://localhost/select-workspace");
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

  it("retains only the two token-gated invitation handlers during maintenance", async () => {
    const base = "http://localhost/api/mobile/invitations/";
    const validate = await middleware(new NextRequest(base + "validate?token=test"));
    const accept = await middleware(new NextRequest(base + "accept", { method: "POST" }));
    expect(validate.headers.get("x-middleware-next")).toBe("1");
    expect(accept.headers.get("x-middleware-next")).toBe("1");
    expect((await middleware(new NextRequest(base + "other"))).status).toBe(503);
    expect((await middleware(new NextRequest("http://localhost/api/mobile/profile"))).status).toBe(503);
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
