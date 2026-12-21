import { beforeEach, describe, expect, it, vi } from "vitest";
import { Permission, TeamFunctionCode, type TeamFunction } from "@hhousing/api-contracts";

const { isAccountOwnerMock } = vi.hoisted(() => ({
  isAccountOwnerMock: vi.fn()
}));

vi.mock("../../lib/operator-context", () => ({
  isAccountOwner: isAccountOwnerMock
}));

vi.mock("../entitlements/require-module-entitlement", () => ({
  rejectIfModuleNotEntitled: vi.fn().mockResolvedValue(null)
}));

vi.mock("../audit-log", () => ({
  logOperatorAuditEvent: vi.fn().mockResolvedValue(undefined)
}));

import { inviteOwner } from "./owner-invitations";

function session() {
  return {
    userId: "user-1",
    role: "operator" as const,
    organizationId: "org-1",
    capabilities: { canOwnProperties: true },
    memberships: [{
      id: "mem-1",
      userId: "user-1",
      organizationId: "org-1",
      organizationName: "Org",
      role: "operator" as const,
      status: "active" as const,
      capabilities: { canOwnProperties: true },
      createdAtIso: "2026-01-01T00:00:00.000Z"
    }]
  };
}

function leasingFunctions(): TeamFunction[] {
  return [{
    id: "fn-1",
    organizationId: "org-1",
    functionCode: TeamFunctionCode.LEASING_AGENT,
    displayName: "Leasing",
    description: null,
    permissions: [Permission.VIEW_LEASE, Permission.MANAGE_TENANTS],
    createdAt: new Date("2026-01-01T00:00:00.000Z")
  }];
}

describe("inviteOwner", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isAccountOwnerMock.mockResolvedValue(false);
  });

  it("denies owner invitations without MANAGE_PROPERTIES", async () => {
    const result = await inviteOwner(
      {
        ownerId: "owner-1",
        body: { email: "owner@example.com" },
        session: session()
      },
      {
        repository: {} as never,
        propertyRepository: {} as never,
        createId: () => "owi-1",
        inviteLinkBaseUrl: "http://localhost:3001/owner-invite",
        teamFunctionsRepository: {
          listMemberFunctions: vi.fn().mockResolvedValue(leasingFunctions())
        }
      }
    );

    expect(result.status).toBe(403);
  });

  it("omits the activation link from the API response", async () => {
    isAccountOwnerMock.mockResolvedValue(true);
    const sendInvitationEmail = vi.fn().mockResolvedValue(undefined);

    const result = await inviteOwner(
      {
        ownerId: "owner-1",
        body: { email: "owner@example.com" },
        session: session()
      },
      {
        repository: {
          revokeActiveOwnerInvitations: vi.fn().mockResolvedValue(undefined),
          createOwnerInvitation: vi.fn().mockResolvedValue({
            id: "owi-1",
            ownerId: "owner-1",
            organizationId: "org-1",
            email: "owner@example.com",
            ownerName: "Owner",
            organizationName: "Org",
            expiresAtIso: "2026-12-28T00:00:00.000Z"
          })
        } as never,
        propertyRepository: {
          getOwnerById: vi.fn().mockResolvedValue({
            id: "owner-1",
            ownerType: "client"
          }),
          getOrganizationById: vi.fn().mockResolvedValue({
            id: "org-1",
            name: "Org",
            brandId: "brand_haraka"
          })
        } as never,
        createId: () => "owi-1",
        createToken: () => "secret-token",
        inviteLinkBaseUrl: "http://localhost:3001/owner-invite",
        sendInvitationEmail,
        teamFunctionsRepository: {
          listMemberFunctions: vi.fn().mockResolvedValue([])
        }
      }
    );

    expect(result.status).toBe(201);
    expect(result.body.success).toBe(true);
    if (result.body.success) {
      expect(result.body.data).toEqual({
        invitationId: "owi-1",
        ownerId: "owner-1",
        email: "owner@example.com",
        expiresAtIso: "2026-12-28T00:00:00.000Z"
      });
      expect(JSON.stringify(result.body.data)).not.toContain("activationLink");
      expect(JSON.stringify(result.body.data)).not.toContain("secret-token");
    }
    expect(sendInvitationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        activationLink: expect.stringContaining("secret-token")
      })
    );
  });
});
