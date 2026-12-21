import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUserMock, listAuthorizedWorkspacesMock, writeWorkspaceModeMock } = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  listAuthorizedWorkspacesMock: vi.fn(),
  writeWorkspaceModeMock: vi.fn()
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [],
    set: () => undefined
  })
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: getUserMock
    }
  })
}));

vi.mock("../../../../lib/auth/list-authorized-workspaces", () => ({
  listAuthorizedWorkspaces: listAuthorizedWorkspacesMock
}));

vi.mock("../../../../lib/auth/workspace-mode", async () => {
  const actual = await vi.importActual<typeof import("../../../../lib/auth/workspace-mode")>(
    "../../../../lib/auth/workspace-mode"
  );
  return {
    ...actual,
    writeWorkspaceMode: writeWorkspaceModeMock
  };
});

import { GET, POST } from "./route";

describe("/api/auth/workspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUserMock.mockResolvedValue({ data: { user: null } });
  });

  it("rejects unauthenticated GET", async () => {
    const response = await GET();
    expect(response.status).toBe(401);
  });

  it("rejects unauthenticated POST", async () => {
    const response = await POST(
      new Request("http://localhost/api/auth/workspace", {
        method: "POST",
        body: JSON.stringify({ mode: "operator" }),
        headers: { "content-type": "application/json" }
      })
    );
    expect(response.status).toBe(401);
  });

  it("rejects a workspace mode the caller is not authorized to use", async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: "user-1" } } });
    listAuthorizedWorkspacesMock.mockResolvedValue([
      { kind: "operator", href: "/dashboard", label: "Gestion immobilière" }
    ]);

    const response = await POST(
      new Request("http://localhost/api/auth/workspace", {
        method: "POST",
        body: JSON.stringify({ mode: "platform" }),
        headers: { "content-type": "application/json" }
      })
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toMatch(/not available/i);
    expect(writeWorkspaceModeMock).not.toHaveBeenCalled();
  });
});
