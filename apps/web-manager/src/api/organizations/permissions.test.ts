import { beforeEach, describe, expect, it, vi } from "vitest";
import { Permission } from "@hhousing/api-contracts";

const { isAccountOwnerMock } = vi.hoisted(() => ({
  isAccountOwnerMock: vi.fn()
}));

vi.mock("../../lib/operator-context", () => ({
  isAccountOwner: isAccountOwnerMock
}));

import { requirePermission } from "./permissions";

describe("requirePermission (NHO-55)", () => {
  const listMemberFunctions = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    isAccountOwnerMock.mockResolvedValue(false);
  });

  it("allows the organization principal with empty team functions", async () => {
    listMemberFunctions.mockResolvedValue([]);
    isAccountOwnerMock.mockResolvedValue(true);

    const result = await requirePermission(
      {
        userId: "user_1",
        role: "operator",
        organizationId: "org_1",
        memberships: [{ id: "mem_1", organizationId: "org_1", role: "operator" }]
      } as never,
      Permission.MANAGE_PROPERTIES,
      { listMemberFunctions },
      true,
      { entitlementDeps: null }
    );

    expect(result.success).toBe(true);
  });

  it("denies operators with empty team functions who are not the organization principal", async () => {
    listMemberFunctions.mockResolvedValue([]);
    isAccountOwnerMock.mockResolvedValue(false);

    const result = await requirePermission(
      {
        userId: "user_pm",
        role: "operator",
        organizationId: "org_1",
        memberships: [{ id: "mem_pm", organizationId: "org_1", role: "operator" }]
      } as never,
      Permission.MANAGE_PROPERTIES,
      { listMemberFunctions },
      true,
      { entitlementDeps: null }
    );

    expect(result).toMatchObject({
      success: false,
      code: "FORBIDDEN",
      error: "No team functions assigned"
    });
  });

  it("allows the organization principal with empty functions", async () => {
    listMemberFunctions.mockResolvedValue([]);
    isAccountOwnerMock.mockResolvedValue(true);

    const result = await requirePermission(
      {
        userId: "user_owner",
        role: "operator",
        organizationId: "org_1",
        memberships: [{ id: "mem_owner", organizationId: "org_1", role: "operator" }]
      } as never,
      Permission.MANAGE_PROPERTIES,
      { listMemberFunctions },
      true,
      { entitlementDeps: null }
    );

    expect(result.success).toBe(true);
  });

  it("denies writes when membership for the current org is missing", async () => {
    const result = await requirePermission(
      {
        userId: "user_1",
        role: "operator",
        organizationId: "org_1",
        memberships: []
      } as never,
      Permission.CREATE_LEASE,
      { listMemberFunctions },
      true,
      { entitlementDeps: null }
    );

    expect(result).toMatchObject({
      success: false,
      code: "FORBIDDEN",
      error: "Organization membership required"
    });
    expect(listMemberFunctions).not.toHaveBeenCalled();
  });

  it("denies MANAGE_PROPERTIES for a leasing-only operator", async () => {
    listMemberFunctions.mockResolvedValue([
      {
        id: "fn-lease",
        organizationId: "org_1",
        functionCode: "LEASING_AGENT",
        displayName: "Leasing",
        description: null,
        permissions: [Permission.VIEW_LEASE, Permission.MANAGE_TENANTS],
        createdAt: new Date("2026-01-01T00:00:00.000Z")
      }
    ]);

    const result = await requirePermission(
      {
        userId: "user_lease",
        role: "operator",
        organizationId: "org_1",
        memberships: [{ id: "mem_lease", organizationId: "org_1", role: "operator" }]
      } as never,
      Permission.MANAGE_PROPERTIES,
      { listMemberFunctions },
      true,
      { entitlementDeps: null }
    );

    expect(result).toMatchObject({
      success: false,
      code: "FORBIDDEN"
    });
  });

  it("fails closed when the team functions relation is missing", async () => {
    const missing = Object.assign(new Error("relation team_functions does not exist"), { code: "42P01" });
    listMemberFunctions.mockRejectedValue(missing);

    const result = await requirePermission(
      {
        userId: "user_1",
        role: "operator",
        organizationId: "org_1",
        memberships: [{ id: "mem_1", organizationId: "org_1", role: "operator" }]
      } as never,
      Permission.MANAGE_PROPERTIES,
      { listMemberFunctions },
      true,
      { entitlementDeps: null }
    );

    expect(result).toMatchObject({
      success: false,
      code: "INTERNAL_ERROR"
    });
  });
});
