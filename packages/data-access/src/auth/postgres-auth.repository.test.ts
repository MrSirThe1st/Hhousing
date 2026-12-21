import { describe, expect, it, vi } from "vitest";
import { createPostgresAuthRepository } from "./postgres-auth.repository";

describe("deleteTenantMembership", () => {
  it("deletes only the tenant membership for the given user and organization", async () => {
    const query = vi.fn().mockResolvedValue({ rowCount: 1, rows: [] });
    const repository = createPostgresAuthRepository({ query } as never);

    await repository.deleteTenantMembership("user-1", "org-1");

    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = query.mock.calls[0] as [string, string[]];
    expect(sql).toMatch(/delete from organization_memberships/i);
    expect(sql).toMatch(/role = 'tenant'/);
    expect(sql).toMatch(/organization_id = \$2/);
    expect(params).toEqual(["user-1", "org-1"]);
  });
});
