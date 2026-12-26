import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, PATCH } from "./route";

const mocks = vi.hoisted(() => ({
  getDocumentById: vi.fn(), updateDocument: vi.fn(), listDocumentVersions: vi.fn(),
  permission: vi.fn(), getScope: vi.fn(), audit: vi.fn()
}));
vi.mock("../../../../api", () => ({ deleteDocument: vi.fn() }));
vi.mock("../../../../api/audit-log", () => ({ logOperatorAuditEvent: mocks.audit }));
vi.mock("../../../../api/organizations/permissions", () => ({ requirePermission: mocks.permission }));
vi.mock("../../../../api/shared", () => ({
  requireOperatorSession: () => ({ success: true, data: { organizationId: "org", userId: "operator" } }),
  mapErrorCodeToHttpStatus: () => 403
}));
vi.mock("../../../../api/entitlements/require-module-entitlement", () => ({
  rejectIfApiPathModuleNotEntitled: async () => null
}));
vi.mock("../../../../auth/session-adapter", () => ({ extractAuthSessionFromCookies: async () => ({}) }));
vi.mock("../../../../lib/operator-scope-portfolio", async importOriginal => ({
  ...await importOriginal<typeof import("../../../../lib/operator-scope-portfolio")>(),
  getScopedPortfolioData: mocks.getScope
}));
vi.mock("../../shared", () => ({
  createDocumentRepo: () => mocks,
  createTeamFunctionsRepo: () => ({}),
  jsonResponse: (status: number, data: unknown) => Response.json(data, { status })
}));

const context = { params: Promise.resolve({ id: "doc" }) };
const url = "https://example.test/api/documents/doc";
const patch = (body: unknown) => PATCH(new Request(url, { method: "PATCH", body: JSON.stringify(body) }), context);

describe("document workspace access", () => {
  const document = { id: "doc", organizationId: "org", attachmentType: "lease", attachmentId: "lease", versionNumber: 2 };
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.permission.mockResolvedValue({ success: true });
    mocks.getDocumentById.mockResolvedValue(document);
    mocks.getScope.mockResolvedValue({ leaseIds: new Set(["lease"]), propertyIds: new Set() });
  });

  it("refuses cross-organization documents before listing versions", async () => {
    mocks.getDocumentById.mockResolvedValue({ ...document, organizationId: "other" });
    expect((await GET(new Request(url), context)).status).toBe(404);
    expect(mocks.getDocumentById).toHaveBeenCalledWith("doc", "org");
    expect(mocks.listDocumentVersions).not.toHaveBeenCalled();
  });

  it("rejects editing an association outside the portfolio and denied archive requests", async () => {
    expect((await patch({ action: "edit", metadata: {
      title: "Bail", description: null, expiresOn: null, documentType: "lease_agreement",
      attachmentType: "property", attachmentId: "other_property"
    } })).status).toBe(404);
    mocks.permission.mockResolvedValue({ success: false, code: "FORBIDDEN" });
    expect((await patch({ action: "archive" })).status).toBe(403);
    expect(mocks.updateDocument).not.toHaveBeenCalled();
  });

  it("keeps out-of-scope history and storage keys out of the response", async () => {
    mocks.listDocumentVersions.mockResolvedValue([
      { versionNumber: 1, attachmentType: "lease", attachmentId: "outside", fileUrl: "org/one", fileName: "one.pdf" },
      { versionNumber: 2, attachmentType: "lease", attachmentId: "lease", fileUrl: "org/two", fileName: "two.pdf" }
    ]);
    const response = await GET(new Request(url), context);
    expect(await response.json()).toEqual({ success: true, data: { versions: [{ versionNumber: 2, fileName: "two.pdf" }] } });
  });

  it("rejects a version path pointing at a different document before writing", async () => {
    expect((await patch({ action: "version", file: { fileName: "a.pdf", mimeType: "application/pdf", fileSize: 20,
      fileUrl: "org/workspace/another/c6694294-20ef-44fc-8bbf-acde78501f67/a.pdf" } })).status).toBe(400);
    expect(mocks.updateDocument).not.toHaveBeenCalled();
  });
});
