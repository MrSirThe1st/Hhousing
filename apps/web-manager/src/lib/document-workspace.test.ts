import { describe, expect, it } from "vitest";
import { getDocumentExpiry, isWorkspaceDocumentKey } from "./document-workspace";
import { documentMatchesContext, type ScopedPortfolioData } from "./operator-scope-portfolio";
import { isV1DeferredNavHref } from "./v1-deferred-features";

describe("document workspace", () => {
  it("treats today and the next 30 calendar days as expiring soon", () => {
    const now = new Date("2026-12-26T15:00:00Z");
    expect(getDocumentExpiry("2026-12-25", now)).toBe("expired");
    expect(getDocumentExpiry("2026-12-26", now)).toBe("soon");
    expect(getDocumentExpiry("2027-01-25", now)).toBe("soon");
    expect(getDocumentExpiry("2027-01-26", now)).toBe("valid");
    expect(getDocumentExpiry(null, now)).toBe("valid");
  });

  it("restricts new versions to the current organization and document", () => {
    const file = "c6694294-20ef-44fc-8bbf-acde78501f67/file.pdf";
    expect(isWorkspaceDocumentKey(`org/workspace/doc/${file}`, "org", "doc")).toBe(true);
    for (const prefix of ["other/workspace/doc", "org/workspace/different", "org/workspace/doc/.."]) {
      expect(isWorkspaceDocumentKey(`${prefix}/${file}`, "org", "doc")).toBe(false);
    }
  });

  it("inherits only scoped lease documents on the matching tenant and property", () => {
    const scoped = {
      leases: [{ id: "lease", tenantId: "tenant", unitId: "unit" }],
      properties: [{ property: { id: "property" }, units: [{ id: "unit" }] }]
    } as ScopedPortfolioData;
    const document = { attachmentType: "lease", attachmentId: "lease" } as const;
    expect(documentMatchesContext(document, "tenant", "tenant", scoped)).toBe(true);
    expect(documentMatchesContext(document, "property", "property", scoped)).toBe(true);
    expect(documentMatchesContext(document, "tenant", "other", scoped)).toBe(false);
    expect(documentMatchesContext(document, "property", "property", { ...scoped, leases: [] })).toBe(false);
  });

  it("defers Messages navigation without hiding Documents", () => {
    expect(isV1DeferredNavHref("/dashboard/messages")).toBe(true);
    expect(isV1DeferredNavHref("/dashboard/documents")).toBe(false);
  });
});
