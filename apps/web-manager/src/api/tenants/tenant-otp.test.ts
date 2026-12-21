import { createHash } from "crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyTenantLoginOtp } from "./tenant-otp";

function hashOtpCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

describe("verifyTenantLoginOtp", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("does not rotate the password of an existing Auth user", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("/auth/v1/admin/users?per_page=200")) {
        return new Response(JSON.stringify({
          users: [{ id: "user-1", email: "tenant@example.com" }]
        }), { status: 200 });
      }
      if (String(url).includes("/auth/v1/admin/generate_link")) {
        return new Response(JSON.stringify({ hashed_token: "hash-1" }), { status: 200 });
      }
      if (String(url).includes("/auth/v1/verify")) {
        return new Response(JSON.stringify({
          access_token: "access",
          refresh_token: "refresh",
          expires_in: 3600
        }), { status: 200 });
      }
      throw new Error(`Unexpected fetch ${url} ${init?.method ?? ""}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await verifyTenantLoginOtp(
      { phone: "0990000000", code: "123456" },
      {
        tenantRepository: {
          getTenantById: vi.fn().mockResolvedValue({
            id: "ten-1",
            organizationId: "org-1",
            authUserId: "user-1",
            email: "tenant@example.com",
            accountStatus: "active"
          }),
          linkTenantAuthUser: vi.fn()
        } as never,
        otpRepository: {
          getLatestActiveOtp: vi.fn().mockResolvedValue({
            id: "otp-1",
            tenantId: "ten-1",
            organizationId: "org-1",
            attemptCount: 0,
            codeHash: hashOtpCode("123456")
          }),
          incrementAttemptCount: vi.fn(),
          markConsumed: vi.fn()
        } as never,
        authRepository: {
          getMembershipByUserAndOrg: vi.fn().mockResolvedValue({
            id: "mem-1",
            role: "tenant",
            status: "active"
          })
        } as never,
        createMembershipId: () => "mem-new",
        supabaseAdminUrl: "https://example.supabase.co",
        supabaseServiceRoleKey: "service",
        supabaseAnonKey: "anon",
        assertTenantAccess: vi.fn().mockResolvedValue({ success: true })
      }
    );

    expect(result.status).toBe(200);
    expect(fetchMock.mock.calls.some(([url, init]) =>
      String(url).includes("/auth/v1/admin/users/user-1") && init?.method === "PUT"
    )).toBe(false);
  });

  it("rejects a same-organization non-tenant membership", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("/auth/v1/admin/users?per_page=200")) {
        return new Response(JSON.stringify({
          users: [{ id: "user-1", email: "tenant@example.com" }]
        }), { status: 200 });
      }
      throw new Error(`Unexpected fetch ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await verifyTenantLoginOtp(
      { phone: "0990000000", code: "123456" },
      {
        tenantRepository: {
          getTenantById: vi.fn().mockResolvedValue({
            id: "ten-1",
            organizationId: "org-1",
            authUserId: "user-1",
            email: "tenant@example.com"
          })
        } as never,
        otpRepository: {
          getLatestActiveOtp: vi.fn().mockResolvedValue({
            id: "otp-1",
            tenantId: "ten-1",
            organizationId: "org-1",
            attemptCount: 0,
            codeHash: hashOtpCode("123456")
          }),
          incrementAttemptCount: vi.fn(),
          markConsumed: vi.fn()
        } as never,
        authRepository: {
          getMembershipByUserAndOrg: vi.fn().mockResolvedValue({
            id: "mem-op",
            role: "operator",
            status: "active"
          })
        } as never,
        createMembershipId: () => "mem-new",
        supabaseAdminUrl: "https://example.supabase.co",
        supabaseServiceRoleKey: "service",
        supabaseAnonKey: "anon"
      }
    );

    expect(result.status).toBe(409);
  });

  it("keeps tenant OTP available when the same identity is an operator in another organization", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("/auth/v1/admin/users?per_page=200")) {
        return new Response(JSON.stringify({
          users: [{ id: "user-1", email: "tenant@example.com" }]
        }), { status: 200 });
      }
      if (String(url).includes("/auth/v1/admin/generate_link")) {
        return new Response(JSON.stringify({ hashed_token: "hash-1" }), { status: 200 });
      }
      if (String(url).includes("/auth/v1/verify")) {
        return new Response(JSON.stringify({
          access_token: "access",
          refresh_token: "refresh",
          expires_in: 3600
        }), { status: 200 });
      }
      throw new Error(`Unexpected fetch ${url} ${init?.method ?? ""}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await verifyTenantLoginOtp(
      { phone: "0990000000", code: "123456" },
      {
        tenantRepository: {
          getTenantById: vi.fn().mockResolvedValue({
            id: "ten-1",
            organizationId: "org-tenant",
            authUserId: "user-1",
            email: "tenant@example.com",
            accountStatus: "active"
          }),
          linkTenantAuthUser: vi.fn()
        } as never,
        otpRepository: {
          getLatestActiveOtp: vi.fn().mockResolvedValue({
            id: "otp-1",
            tenantId: "ten-1",
            organizationId: "org-tenant",
            attemptCount: 0,
            codeHash: hashOtpCode("123456")
          }),
          incrementAttemptCount: vi.fn(),
          markConsumed: vi.fn()
        } as never,
        authRepository: {
          getMembershipByUserAndOrg: vi.fn().mockResolvedValue({
            id: "mem-ten",
            role: "tenant",
            status: "active"
          })
        } as never,
        createMembershipId: () => "mem-new",
        supabaseAdminUrl: "https://example.supabase.co",
        supabaseServiceRoleKey: "service",
        supabaseAnonKey: "anon",
        assertTenantAccess: vi.fn().mockResolvedValue({ success: true })
      }
    );

    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });
});
