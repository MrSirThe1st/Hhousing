/**
 * NHO-42 — two-org IDOR regression suite.
 *
 * Document file download is exercised here. Additional P0 route coverage lives in:
 * - app/api/properties/[id]/route.test.ts
 * - app/api/units/[id]/route.test.ts
 * - app/api/tenants/[id]/route.test.ts
 * - app/api/leases/[id]/route.test.ts
 * - app/api/payments/[id]/route.test.ts
 * - app/api/expenses/[id]/route.test.ts
 * - api/documents/document-file.test.ts
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireOperatorSessionMock, requirePermissionMock, mapErrorCodeToHttpStatusMock } = vi.hoisted(() => ({
  requireOperatorSessionMock: vi.fn(),
  requirePermissionMock: vi.fn(),
  mapErrorCodeToHttpStatusMock: vi.fn((code: string) => (code === "UNAUTHORIZED" ? 401 : 403))
}));

vi.mock("../shared", () => ({
  requireOperatorSession: requireOperatorSessionMock,
  mapErrorCodeToHttpStatus: mapErrorCodeToHttpStatusMock
}));

vi.mock("../organizations/permissions", () => ({
  requirePermission: requirePermissionMock
}));

import { resolveOperatorDocumentFile } from "../documents/document-file";

describe("NHO-42 org IDOR suite", () => {
  const orgA = "org_a";

  beforeEach(() => {
    vi.clearAllMocks();
    requireOperatorSessionMock.mockReturnValue({
      success: true,
      data: {
        userId: "user_a",
        role: "operator",
        organizationId: orgA,
        memberships: [{ id: "mem_a", organizationId: orgA, role: "operator" }]
      }
    });
    requirePermissionMock.mockResolvedValue({ success: true, data: {} });
  });

  it("document file download cannot resolve org B document for org A session", async () => {
    const getDocumentById = vi.fn().mockImplementation(async (documentId: string, organizationId: string) => {
      if (organizationId !== orgA) {
        return null;
      }
      if (documentId === "doc_b") {
        return null;
      }
      return {
        id: documentId,
        organizationId: orgA,
        fileName: "a.pdf",
        fileUrl: `org_a/lease/lease_a/a.pdf`,
        mimeType: "application/pdf",
        attachmentType: "lease",
        attachmentId: "lease_a"
      };
    });
    const createSignedUrl = vi.fn();

    const result = await resolveOperatorDocumentFile(
      {
        documentId: "doc_b",
        session: { role: "operator" } as never,
        scopedPortfolio: {
          currentScope: "managed",
          properties: [],
          propertyIds: new Set(),
          unitIds: new Set(),
          leases: [],
          leaseIds: new Set(["lease_a"]),
          tenantIds: new Set()
        } as never
      },
      {
        repository: { getDocumentById } as never,
        teamFunctionsRepository: { listMemberFunctions: vi.fn() },
        createSignedUrl
      }
    );

    expect(getDocumentById).toHaveBeenCalledWith("doc_b", orgA);
    expect(result.status).toBe(404);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});
