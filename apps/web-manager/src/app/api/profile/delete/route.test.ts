import { beforeEach, describe, expect, it, vi } from "vitest";

const { extractAuthSessionFromCookiesMock, queryMock, connectMock, endMock, deleteUserMock } = vi.hoisted(() => ({
  extractAuthSessionFromCookiesMock: vi.fn(),
  queryMock: vi.fn(),
  connectMock: vi.fn(),
  endMock: vi.fn(),
  deleteUserMock: vi.fn()
}));

vi.mock("../../../../auth/session-adapter", () => ({
  extractAuthSessionFromCookies: extractAuthSessionFromCookiesMock
}));

vi.mock("pg", () => ({
  Pool: class {
    connect = connectMock;
    end = endMock;
  }
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: { admin: { deleteUser: deleteUserMock } }
  })
}));

import { POST } from "./route";

function operatorSession() {
  return {
    userId: "user-1",
    role: "operator",
    organizationId: "org-1",
    capabilities: { canOwnProperties: false },
    memberships: [{ id: "mem-1", organizationId: "org-1", role: "operator" }]
  };
}

describe("POST /api/profile/delete", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    extractAuthSessionFromCookiesMock.mockResolvedValue(operatorSession());
    connectMock.mockResolvedValue({
      query: queryMock,
      release: vi.fn()
    });
    endMock.mockResolvedValue(undefined);
    deleteUserMock.mockResolvedValue({ error: null });
    queryMock.mockImplementation(async (sql: string) => {
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("from organizations")) {
        return { rows: [], rowCount: 0 };
      }
      if (
        sql.includes("from platform_admins")
        || sql.includes("from reseller_admins")
        || sql.includes("from owner_portal_accesses")
      ) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("count(*)")) {
        return { rows: [{ count: "0" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    });
  });

  it("refuses deletion while the caller is an organization principal", async () => {
    queryMock.mockImplementation(async (sql: string) => {
      if (sql === "BEGIN" || sql === "ROLLBACK") {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("from organizations")) {
        return { rows: [{ organization_id: "org-1" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    const response = await POST();
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.code).toBe("ACCOUNT_DELETION_UNAVAILABLE");
    expect(deleteUserMock).not.toHaveBeenCalled();
    expect(queryMock.mock.calls.some(([sql]) => String(sql).includes("delete from organization_memberships"))).toBe(false);
  });

  it("refuses deletion while the caller is a platform administrator", async () => {
    queryMock.mockImplementation(async (sql: string) => {
      if (sql === "BEGIN" || sql === "ROLLBACK") {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("from platform_admins")) {
        return { rows: [{ user_id: "user-1" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    const response = await POST();
    expect(response.status).toBe(409);
    expect(deleteUserMock).not.toHaveBeenCalled();
  });

  it("refuses deletion while the caller is a reseller administrator", async () => {
    queryMock.mockImplementation(async (sql: string) => {
      if (sql === "BEGIN" || sql === "ROLLBACK") {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("from reseller_admins")) {
        return { rows: [{ user_id: "user-1" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    const response = await POST();
    expect(response.status).toBe(409);
    expect(deleteUserMock).not.toHaveBeenCalled();
  });

  it("deletes only the caller memberships and never wipes organizations or finance records", async () => {
    const response = await POST();
    const body = await response.json();
    const sql = queryMock.mock.calls.map(([statement]) => String(statement)).join("\n");

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(sql).toContain("delete from organization_memberships");
    expect(sql).toContain("role = 'operator'");
    expect(sql).not.toMatch(/delete from organizations/i);
    expect(sql).not.toMatch(/delete from finance_ledger_entries/i);
    expect(sql).not.toMatch(/delete from invoices/i);
    expect(sql).not.toMatch(/delete from payments/i);
    expect(deleteUserMock).toHaveBeenCalledWith("user-1");
  });

  it("keeps the Auth user when a tenant membership remains after operator deletion", async () => {
    queryMock.mockImplementation(async (sql: string) => {
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("count(*)")) {
        return { rows: [{ count: "1" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    const response = await POST();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(deleteUserMock).not.toHaveBeenCalled();
  });

  it("keeps the Auth user when owner-portal access remains after operator deletion", async () => {
    queryMock.mockImplementation(async (sql: string) => {
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("count(*)")) {
        return { rows: [{ count: "0" }], rowCount: 1 };
      }
      if (sql.includes("from owner_portal_accesses")) {
        return { rows: [{ user_id: "user-1" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    const response = await POST();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(deleteUserMock).not.toHaveBeenCalled();
  });
});
