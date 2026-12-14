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

import { resolveOperatorDocumentFile } from "./document-file";

describe("resolveOperatorDocumentFile", () => {
  const getDocumentById = vi.fn();
  const createSignedUrl = vi.fn();
  const scopedPortfolio = {
    currentScope: "managed" as const,
    properties: [],
    propertyIds: new Set<string>(),
    unitIds: new Set<string>(),
    leases: [],
    leaseIds: new Set(["lease_1"]),
    tenantIds: new Set<string>()
  };

  beforeEach(() => {
    vi.clearAllMocks();
    requireOperatorSessionMock.mockReturnValue({
      success: true,
      data: {
        userId: "user_1",
        role: "landlord",
        organizationId: "org_1",
        memberships: [{ id: "mem_1", organizationId: "org_1", role: "landlord" }]
      }
    });
    requirePermissionMock.mockResolvedValue({ success: true, data: {} });
    getDocumentById.mockResolvedValue({
      id: "doc_1",
      organizationId: "org_1",
      fileName: "bail.pdf",
      fileUrl:
        "https://example.supabase.co/storage/v1/object/public/documents/org_1/lease/lease_1/bail.pdf",
      mimeType: "application/pdf",
      attachmentType: "lease",
      attachmentId: "lease_1"
    });
    createSignedUrl.mockResolvedValue("https://signed.example/bail.pdf");
  });

  it("rejects unauthenticated operators", async () => {
    requireOperatorSessionMock.mockReturnValue({
      success: false,
      code: "UNAUTHORIZED",
      error: "Authentication required"
    });

    const result = await resolveOperatorDocumentFile(
      {
        documentId: "doc_1",
        session: null,
        scopedPortfolio: scopedPortfolio as never
      },
      {
        repository: { getDocumentById } as never,
        teamFunctionsRepository: { listMemberFunctions: vi.fn() },
        createSignedUrl
      }
    );

    expect(result.status).toBe(401);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("returns 404 for documents outside the operator organization", async () => {
    getDocumentById.mockResolvedValue(null);

    const result = await resolveOperatorDocumentFile(
      {
        documentId: "doc_other",
        session: { role: "landlord" } as never,
        scopedPortfolio: scopedPortfolio as never
      },
      {
        repository: { getDocumentById } as never,
        teamFunctionsRepository: { listMemberFunctions: vi.fn() },
        createSignedUrl
      }
    );

    expect(result.status).toBe(404);
    if ("body" in result) {
      expect(result.body).toMatchObject({ success: false, code: "NOT_FOUND" });
    }
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("signs an in-scope document for authorized operators", async () => {
    const result = await resolveOperatorDocumentFile(
      {
        documentId: "doc_1",
        session: { role: "landlord" } as never,
        scopedPortfolio: scopedPortfolio as never
      },
      {
        repository: { getDocumentById } as never,
        teamFunctionsRepository: { listMemberFunctions: vi.fn() },
        createSignedUrl
      }
    );

    expect(result).toMatchObject({
      status: 302,
      redirectUrl: "https://signed.example/bail.pdf",
      fileName: "bail.pdf"
    });
    expect(createSignedUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        objectPath: "org_1/lease/lease_1/bail.pdf"
      })
    );
  });

  it("returns 404 when file_url path belongs to another organization (poisoned path)", async () => {
    getDocumentById.mockResolvedValue({
      id: "doc_1",
      organizationId: "org_1",
      fileName: "stolen.pdf",
      fileUrl: "org_other/lease/lease_x/stolen.pdf",
      mimeType: "application/pdf",
      attachmentType: "lease",
      attachmentId: "lease_1"
    });

    const result = await resolveOperatorDocumentFile(
      {
        documentId: "doc_1",
        session: { role: "landlord" } as never,
        scopedPortfolio: scopedPortfolio as never
      },
      {
        repository: { getDocumentById } as never,
        teamFunctionsRepository: { listMemberFunctions: vi.fn() },
        createSignedUrl
      }
    );

    expect(result.status).toBe(404);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});
