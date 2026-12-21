import { describe, expect, it, vi } from "vitest";
import { listWorkspaceKindsFromSupabase } from "./list-workspace-kinds-edge";

function thenable(data: unknown[]) {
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

describe("listWorkspaceKindsFromSupabase", () => {
  it("fails closed for brand workspaces when the host cannot be resolved", async () => {
    const from = vi.fn((table: string) => {
      if (table === "platform_admins") {
        return { select: vi.fn().mockReturnValue(thenable([{ user_id: "usr_1" }])) };
      }
      if (table === "public_brand_maintenance") {
        return { select: vi.fn().mockReturnValue(thenable([])) };
      }
      return { select: vi.fn().mockReturnValue(thenable([{ organization_id: "org_1" }])) };
    });

    await expect(
      listWorkspaceKindsFromSupabase({ from } as never, "usr_1", "unknown.example")
    ).resolves.toEqual(["platform"]);
  });

  it("counts brand-scoped operator and owner workspaces", async () => {
    const from = vi.fn((table: string) => {
      if (table === "platform_admins") {
        return { select: vi.fn().mockReturnValue(thenable([])) };
      }
      if (table === "public_brand_maintenance") {
        return {
          select: vi.fn().mockReturnValue(
            thenable([{ brand_id: "brand_haraka", brand_status: "active" }])
          )
        };
      }
      if (table === "public_reseller_admin_workspaces") {
        return { select: vi.fn().mockReturnValue(thenable([])) };
      }
      if (table === "organization_memberships") {
        return { select: vi.fn().mockReturnValue(thenable([{ organization_id: "org_1" }])) };
      }
      if (table === "organizations") {
        return {
          select: vi.fn().mockReturnValue(
            thenable([{ id: "org_1", brand_id: "brand_haraka", status: "active" }])
          )
        };
      }
      if (table === "public_owner_portal_workspaces") {
        return { select: vi.fn().mockReturnValue(thenable([{ organization_id: "org_1" }])) };
      }
      return { select: vi.fn().mockReturnValue(thenable([])) };
    });

    await expect(
      listWorkspaceKindsFromSupabase({ from } as never, "usr_1", "localhost")
    ).resolves.toEqual(["operator", "owner"]);
  });
});
