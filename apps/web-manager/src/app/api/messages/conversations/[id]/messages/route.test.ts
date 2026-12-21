import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  extractAuthSessionFromCookiesMock,
  getManagerConversationDetailMock,
  getScopedPortfolioDataMock,
  sendManagerMessageMock
} = vi.hoisted(() => ({
  extractAuthSessionFromCookiesMock: vi.fn(),
  getManagerConversationDetailMock: vi.fn(),
  getScopedPortfolioDataMock: vi.fn(),
  sendManagerMessageMock: vi.fn()
}));

vi.mock("../../../../../../auth/session-adapter", () => ({
  extractAuthSessionFromCookies: extractAuthSessionFromCookiesMock
}));
vi.mock("../../../../../../api/entitlements/require-module-entitlement", () => ({
  rejectIfApiPathModuleNotEntitled: vi.fn().mockResolvedValue(null),
  rejectIfModuleNotEntitled: vi.fn().mockResolvedValue(null)
}));

vi.mock("../../../../shared", async () => {
  const actual = await vi.importActual<typeof import("../../../../shared")>("../../../../shared");
  return {
    ...actual,
    createMessageRepo: () => ({
      listManagerConversations: vi.fn(),
      getManagerConversationDetail: getManagerConversationDetailMock,
      startManagerConversation: vi.fn(),
      sendManagerMessage: vi.fn(),
      markManagerConversationRead: vi.fn()
    }),
    createTeamFunctionsRepo: () => ({
      listMemberFunctions: vi.fn().mockResolvedValue([])
    })
  };
});

vi.mock("../../../../../../api", async () => {
  const actual = await vi.importActual<typeof import("../../../../../../api")>("../../../../../../api");
  return {
    ...actual,
    sendManagerMessage: sendManagerMessageMock
  };
});

vi.mock("../../../../../../lib/operator-scope-portfolio", () => ({
  getScopedPortfolioData: getScopedPortfolioDataMock
}));

import { POST } from "./route";

describe("POST /api/messages/conversations/[id]/messages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getManagerConversationDetailMock.mockResolvedValue({
      context: {
        unit: {
          id: "unit-1",
          propertyId: "prop-1",
          propertyName: "Sunset"
        }
      }
    });
    getScopedPortfolioDataMock.mockResolvedValue({
      currentScope: "owned",
      properties: [],
      propertyIds: new Set(["prop-1"]),
      unitIds: new Set(["unit-1"]),
      leases: [],
      leaseIds: new Set(),
      tenantIds: new Set(["tenant-1"])
    });
  });

  it("returns validation error for invalid json", async () => {
    extractAuthSessionFromCookiesMock.mockResolvedValue({
      userId: "user-1",
      role: "operator",
      organizationId: "org-1",
      memberships: [{ id: "m-1", organizationId: "org-1", role: "operator" }]
    });
    const response = await POST(
      new Request("http://localhost/api/messages/conversations/conv-1/messages", {
        method: "POST",
        body: "{invalid",
        headers: { "content-type": "application/json" }
      }),
      { params: Promise.resolve({ id: "conv-1" }) }
    );

    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe("VALIDATION_ERROR");
    expect(sendManagerMessageMock).not.toHaveBeenCalled();
  });

  it("returns auth failure", async () => {
    extractAuthSessionFromCookiesMock.mockResolvedValue(null);
    sendManagerMessageMock.mockResolvedValue({
      status: 401,
      body: { success: false, code: "UNAUTHORIZED", error: "Authentication required" }
    });

    const response = await POST(
      new Request("http://localhost/api/messages/conversations/conv-1/messages", {
        method: "POST",
        body: JSON.stringify({ body: "Hello" }),
        headers: { "content-type": "application/json" }
      }),
      { params: Promise.resolve({ id: "conv-1" }) }
    );

    expect(response.status).toBe(401);
    expect((await response.json()).code).toBe("UNAUTHORIZED");
  });

  it("sends a message", async () => {
    extractAuthSessionFromCookiesMock.mockResolvedValue({
      userId: "user-1",
      role: "operator",
      organizationId: "org-1",
      capabilities: { canOwnProperties: true },
      memberships: []
    });

    sendManagerMessageMock.mockResolvedValue({
      status: 201,
      body: {
        success: true,
        data: {
          message: {
            id: "msg-1",
            organizationId: "org-1",
            conversationId: "conv-1",
            senderSide: "manager",
            senderUserId: "user-1",
            body: "Hello",
            createdAtIso: "2026-04-03T10:00:00.000Z"
          }
        }
      }
    });

    const response = await POST(
      new Request("http://localhost/api/messages/conversations/conv-1/messages", {
        method: "POST",
        body: JSON.stringify({ body: "Hello" }),
        headers: { "content-type": "application/json" }
      }),
      { params: Promise.resolve({ id: "conv-1" }) }
    );

    expect(response.status).toBe(201);
    const json = await response.json();
    expect(json.success).toBe(true);
    expect(json.data.message.id).toBe("msg-1");
  });
});
