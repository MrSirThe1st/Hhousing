import { describe, expect, it, vi } from "vitest";
import {
  Permission,
  TeamFunctionCode,
  type AuthSession
} from "@hhousing/api-contracts";
import { requirePermission } from "./permissions";

const operatorSession: AuthSession = {
  userId: "user-1",
  role: "landlord",
  organizationId: "org-reseller",
  capabilities: { canOwnProperties: true },
  memberships: [
    {
      id: "m-1",
      userId: "user-1",
      organizationId: "org-reseller",
      organizationName: "Reseller Org",
      role: "landlord",
      status: "active",
      capabilities: { canOwnProperties: true },
      createdAtIso: "2026-12-14T00:00:00.000Z"
    }
  ]
};

describe("requirePermission + commercial entitlements", () => {
  it("denies when mapped Core module is not entitled (RBAC would otherwise pass)", async () => {
    const result = await requirePermission(
      operatorSession,
      Permission.MANAGE_PROPERTIES,
      { listMemberFunctions: vi.fn().mockResolvedValue([]) },
      true,
      {
        entitlementDeps: {
          getOrganizationById: vi.fn().mockResolvedValue({
            id: "org-reseller",
            name: "Reseller Org",
            platformExperience: "entreprise",
            status: "active",
            createdAtIso: "2026-12-14T00:00:00.000Z",
            brandId: "brand_orbit_synthetic",
            resellerId: "reseller_nhood_synthetic"
          }),
          getOrganizationSubscription: vi.fn().mockResolvedValue({
            id: "sub_1",
            organizationId: "org-reseller",
            packageId: "pkg_1",
            status: "active",
            startsAtIso: "2026-12-14T00:00:00.000Z",
            endsAtIso: null,
            updatedAtIso: "2026-12-14T00:00:00.000Z",
            updatedByUserId: null,
            createdAtIso: "2026-12-14T00:00:00.000Z"
          }),
          getPackageWithEntitlements: vi.fn().mockResolvedValue({
            package: {
              id: "pkg_1",
              resellerId: "reseller_nhood_synthetic",
              code: "core",
              name: "Core",
              description: null,
              status: "active",
              createdAtIso: "2026-12-14T00:00:00.000Z",
              updatedAtIso: "2026-12-14T00:00:00.000Z"
            },
            entitlements: [
              { packageId: "pkg_1", moduleKey: "portfolio", enabled: false }
            ]
          })
        }
      }
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.code).toBe("FEATURE_DISABLED");
    }
  });

  it("does not grant RBAC when module is entitled but permission missing", async () => {
    const result = await requirePermission(
      {
        ...operatorSession,
        role: "property_manager",
        capabilities: { canOwnProperties: false },
        memberships: [
          {
            ...operatorSession.memberships[0]!,
            role: "property_manager",
            capabilities: { canOwnProperties: false }
          }
        ]
      },
      Permission.MANAGE_PROPERTIES,
      {
        listMemberFunctions: vi.fn().mockResolvedValue([
          {
            id: "f-1",
            organizationId: "org-reseller",
            functionCode: TeamFunctionCode.LEASING_AGENT,
            displayName: "Leasing",
            description: null,
            permissions: [Permission.VIEW_PROPERTIES],
            createdAt: new Date("2026-12-14T00:00:00.000Z")
          }
        ])
      },
      true,
      {
        entitlementDeps: {
          getOrganizationById: vi.fn().mockResolvedValue({
            id: "org-reseller",
            name: "Reseller Org",
            platformExperience: "entreprise",
            status: "active",
            createdAtIso: "2026-12-14T00:00:00.000Z",
            brandId: "brand_orbit_synthetic",
            resellerId: "reseller_nhood_synthetic"
          }),
          getOrganizationSubscription: vi.fn().mockResolvedValue({
            id: "sub_1",
            organizationId: "org-reseller",
            packageId: "pkg_1",
            status: "active",
            startsAtIso: "2026-12-14T00:00:00.000Z",
            endsAtIso: null,
            updatedAtIso: "2026-12-14T00:00:00.000Z",
            updatedByUserId: null,
            createdAtIso: "2026-12-14T00:00:00.000Z"
          }),
          getPackageWithEntitlements: vi.fn().mockResolvedValue({
            package: {
              id: "pkg_1",
              resellerId: "reseller_nhood_synthetic",
              code: "core",
              name: "Core",
              description: null,
              status: "active",
              createdAtIso: "2026-12-14T00:00:00.000Z",
              updatedAtIso: "2026-12-14T00:00:00.000Z"
            },
            entitlements: [
              { packageId: "pkg_1", moduleKey: "portfolio", enabled: true }
            ]
          })
        }
      }
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.code).toBe("FORBIDDEN");
      expect(result.error).toMatch(/Missing permission/i);
    }
  });
});
