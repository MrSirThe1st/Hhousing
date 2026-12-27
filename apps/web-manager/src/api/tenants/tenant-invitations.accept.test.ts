import { createHash } from "crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { acceptTenantInvitation, validateTenantInvitation } from "./tenant-invitations";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

describe("validateTenantInvitation", () => {
  it("hides the tenant preview when the brand or organization is unavailable", async () => {
    const assertOrganizationAvailable = vi.fn().mockResolvedValue(false);
    const result = await validateTenantInvitation({ token: "invite-token" }, {
      repository: {
        getTenantInvitationPreviewByTokenHash: vi.fn().mockResolvedValue({
          organizationId: "org-1",
          tenantFullName: "Private Tenant"
        })
      } as never,
      assertOrganizationAvailable
    });
    expect(assertOrganizationAvailable).toHaveBeenCalledWith("org-1");
    expect(result.status).toBe(404);
    expect(result.body.success).toBe(false);
  });
});

describe("acceptTenantInvitation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("does not rotate the password of an existing Auth user", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("/auth/v1/admin/users") && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify({
          users: [{ id: "user-1", email: "tenant@example.com" }]
        }), { status: 200 });
      }
      throw new Error(`Unexpected fetch ${url} ${init?.method ?? ""}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await acceptTenantInvitation(
      {
        body: {
          token: "invite-token",
          password: "new-password"
        }
      },
      {
        repository: {
          getTenantInvitationPreviewByTokenHash: vi.fn().mockResolvedValue({
            invitationId: "inv-1",
            tenantId: "ten-1",
            organizationId: "org-1",
            organizationName: "Org",
            tenantFullName: "Amina",
            tenantEmail: "tenant@example.com",
            tenantPhone: "+243900000001",
            leaseId: null,
            unitId: null,
            leaseStartDate: null,
            leaseEndDate: null,
            monthlyRentAmount: null,
            currencyCode: null,
            expiresAtIso: "2026-12-28T00:00:00.000Z"
          }),
          linkTenantAuthUser: vi.fn().mockResolvedValue({ id: "ten-1" }),
          markTenantInvitationUsed: vi.fn().mockResolvedValue(undefined)
        } as never,
        authRepository: {
          getMembershipByUserAndOrg: vi.fn().mockResolvedValue(null),
          createOrganizationMembership: vi.fn().mockResolvedValue({ id: "mem-1" })
        } as never,
        createMembershipId: () => "mem-1",
        supabaseAdminUrl: "https://example.supabase.co",
        supabaseServiceRoleKey: "service",
        assertOrganizationAvailable: vi.fn().mockResolvedValue(true)
      }
    );

    expect(result.status).toBe(200);
    expect(fetchMock.mock.calls.some(([url, init]) =>
      String(url).includes("/auth/v1/admin/users") && init?.method === "POST"
    )).toBe(false);
    expect(fetchMock.mock.calls.some(([url, init]) =>
      String(url).includes("/auth/v1/admin/users/user-1") && init?.method === "PUT"
    )).toBe(false);
    expect(hashToken("invite-token")).toHaveLength(64);
  });

  it("denies invitation accept when the organization is unavailable", async () => {
    const result = await acceptTenantInvitation(
      {
        body: {
          token: "invite-token",
          password: "new-password"
        }
      },
      {
        repository: {
          getTenantInvitationPreviewByTokenHash: vi.fn().mockResolvedValue({
            invitationId: "inv-1",
            tenantId: "ten-1",
            organizationId: "org-1",
            organizationName: "Org",
            tenantFullName: "Amina",
            tenantEmail: "tenant@example.com",
            tenantPhone: null,
            leaseId: null,
            unitId: null,
            leaseStartDate: null,
            leaseEndDate: null,
            monthlyRentAmount: null,
            currencyCode: null,
            expiresAtIso: "2026-12-28T00:00:00.000Z"
          })
        } as never,
        authRepository: {} as never,
        createMembershipId: () => "mem-1",
        supabaseAdminUrl: "https://example.supabase.co",
        supabaseServiceRoleKey: "service",
        assertOrganizationAvailable: vi.fn().mockResolvedValue(false)
      }
    );

    expect(result.status).toBe(404);
    expect(result.body).toEqual({
      success: false,
      code: "NOT_FOUND",
      error: "Invitation not found or expired"
    });
  });
});
