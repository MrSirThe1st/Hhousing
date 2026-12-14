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

  it("allows landlords with empty team functions", async () => {
    listMemberFunctions.mockResolvedValue([]);

    const result = await requirePermission(
      {
        userId: "user_1",
        role: "landlord",
        organizationId: "org_1",
        memberships: [{ id: "mem_1", organizationId: "org_1", role: "landlord" }]
      } as never,
      Permission.MANAGE_PROPERTIES,
      { listMemberFunctions },
      true,
      { entitlementDeps: null }
    );

    expect(result.success).toBe(true);
  });

  it("denies property managers with empty team functions who are not account owners", async () => {
    listMemberFunctions.mockResolvedValue([]);
    isAccountOwnerMock.mockResolvedValue(false);

    const result = await requirePermission(
      {
        userId: "user_pm",
        role: "property_manager",
        organizationId: "org_1",
        memberships: [{ id: "mem_pm", organizationId: "org_1", role: "property_manager" }]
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

  it("allows founding account-owner property managers with empty functions", async () => {
    listMemberFunctions.mockResolvedValue([]);
    isAccountOwnerMock.mockResolvedValue(true);

    const result = await requirePermission(
      {
        userId: "user_owner",
        role: "property_manager",
        organizationId: "org_1",
        memberships: [{ id: "mem_owner", organizationId: "org_1", role: "property_manager" }]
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
        role: "property_manager",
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
});
