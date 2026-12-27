import { describe, expect, it, vi } from "vitest";
import { loginTenantWithPhonePassword } from "./tenant-phone-login";

describe("loginTenantWithPhonePassword", () => {
  it("rejects invalid body", async () => {
    const result = await loginTenantWithPhonePassword(null, {
      tenantRepository: {
        findTenantByNormalizedPhone: vi.fn(),
        findTenantByEmail: vi.fn()
      } as never,
      supabaseUrl: "https://example.supabase.co",
      supabaseAnonKey: "anon",
      assertTenantAccess: vi.fn()
    });

    expect(result.status).toBe(400);
    expect(result.body.success).toBe(false);
  });

  it("returns unauthorized when tenant is missing", async () => {
    const result = await loginTenantWithPhonePassword(
      { phone: "+243990000000", password: "password1" },
      {
        tenantRepository: {
          findTenantByNormalizedPhone: vi.fn().mockResolvedValue(null),
          findTenantByEmail: vi.fn()
        } as never,
        supabaseUrl: "https://example.supabase.co",
        supabaseAnonKey: "anon",
        assertTenantAccess: vi.fn().mockResolvedValue({ success: true })
      }
    );

    expect(result.status).toBe(401);
    expect(result.body.success).toBe(false);
  });

  it("rejects a valid Supabase session belonging to another identity", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      user: { id: "wrong-user" },
      access_token: "access",
      refresh_token: "refresh"
    })));
    try {
      const assertTenantAccess = vi.fn();
      const result = await loginTenantWithPhonePassword(
        { phone: "0990000000", password: "password1" },
        {
          tenantRepository: {
            findTenantByNormalizedPhone: vi.fn().mockResolvedValue({
              authUserId: "expected-user",
              email: "tenant@example.com"
            })
          } as never,
          supabaseUrl: "https://example.supabase.co",
          supabaseAnonKey: "anon",
          assertTenantAccess
        }
      );
      expect(result.status).toBe(401);
      expect(assertTenantAccess).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("returns session tokens for a valid phone + password", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: { id: "user-1" },
          access_token: "access",
          refresh_token: "refresh",
          expires_in: 3600
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await loginTenantWithPhonePassword(
      { phone: "0990000000", password: "password1" },
      {
        tenantRepository: {
          findTenantByNormalizedPhone: vi.fn().mockResolvedValue({
            id: "tenant-1",
            organizationId: "org-1",
            authUserId: "user-1",
            email: "tenant@example.com"
          }),
          findTenantByEmail: vi.fn()
        } as never,
        supabaseUrl: "https://example.supabase.co",
        supabaseAnonKey: "anon",
        assertTenantAccess: vi.fn().mockResolvedValue({ success: true })
      }
    );

    expect(result.status).toBe(200);
    vi.unstubAllGlobals();
  });

  it("keeps tenant login available when access assertion succeeds for a dual-role identity", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: { id: "user-1" },
          access_token: "access",
          refresh_token: "refresh",
          expires_in: 3600
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);
    const assertTenantAccess = vi.fn().mockResolvedValue({ success: true });

    const result = await loginTenantWithPhonePassword(
      { phone: "0990000000", password: "password1" },
      {
        tenantRepository: {
          findTenantByNormalizedPhone: vi.fn().mockResolvedValue({
            id: "tenant-1",
            organizationId: "org-1",
            authUserId: "user-1",
            email: "tenant@example.com"
          }),
          findTenantByEmail: vi.fn()
        } as never,
        supabaseUrl: "https://example.supabase.co",
        supabaseAnonKey: "anon",
        assertTenantAccess
      }
    );

    expect(result.status).toBe(200);
    expect(assertTenantAccess).toHaveBeenCalledWith({
      userId: "user-1",
      organizationId: "org-1"
    });
    expect(result.body).toEqual({
      success: true,
      data: {
        accessToken: "access",
        refreshToken: "refresh",
        expiresIn: 3600,
        tenantId: "tenant-1",
        organizationId: "org-1"
      }
    });

    vi.unstubAllGlobals();
  });

  it("denies login when tenant organization or brand access is refused", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: { id: "user-1" },
          access_token: "access",
          refresh_token: "refresh",
          expires_in: 3600
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await loginTenantWithPhonePassword(
      { phone: "0990000000", password: "password1" },
      {
        tenantRepository: {
          findTenantByNormalizedPhone: vi.fn().mockResolvedValue({
            id: "tenant-1",
            organizationId: "org-1",
            authUserId: "user-1",
            email: "tenant@example.com"
          }),
          findTenantByEmail: vi.fn()
        } as never,
        supabaseUrl: "https://example.supabase.co",
        supabaseAnonKey: "anon",
        assertTenantAccess: vi.fn().mockResolvedValue({
          success: false,
          code: "FORBIDDEN",
          error: "This organization is not available"
        })
      }
    );

    expect(result.status).toBe(403);
    expect(result.body.success).toBe(false);
    vi.unstubAllGlobals();
  });
});
