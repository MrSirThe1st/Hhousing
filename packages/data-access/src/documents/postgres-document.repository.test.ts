import { describe, expect, it, vi } from "vitest";
import type { Document } from "@hhousing/domain";
import { createPostgresDocumentRepository, type DocumentQueryable } from "./postgres-document.repository";

const current: Document = {
  id: "doc", organizationId: "org", fileName: "first.pdf", fileUrl: "org/first.pdf", mimeType: "application/pdf",
  fileSize: 123, documentType: "lease_agreement", attachmentType: "lease", attachmentId: "lease",
  uploadedBy: "operator", createdAtIso: "2026-01-01T00:00:00Z", versionNumber: 1
};
const row = {
  id: current.id, organization_id: current.organizationId, file_name: current.fileName, file_url: current.fileUrl,
  file_size: current.fileSize, mime_type: current.mimeType, created_at: current.createdAtIso,
  version_number: 1, archived_at: null
};

describe("document workspace persistence", () => {
  it("archives and restores metadata without deleting historical content", async () => {
    const archivedAt = "2026-12-26T00:00:00Z";
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ ...row, archived_at: archivedAt }] }).mockResolvedValueOnce({ rows: [row] });
    const repo = createPostgresDocumentRepository({ query } as DocumentQueryable);
    const archived = await repo.updateDocument(current, { action: "archive" });
    expect(archived?.archivedAtIso).toBe(archivedAt);
    expect(archived?.fileUrl).toBe(current.fileUrl);
    const restored = await repo.updateDocument({ ...current, archivedAtIso: archivedAt }, { action: "restore" });
    expect(restored?.archivedAtIso).toBeNull();
    expect(query.mock.calls[0][0]).toContain("organization_id = $2");
    expect(query.mock.calls[1][0]).toContain("archived_at=null");
  });

  it("atomically preserves a previous version, scopes both writes and rejects stale changes", async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ ...row, version_number: 2, file_url: "org/second.pdf" }] })
      .mockResolvedValueOnce({ rows: [] });
    const repo = createPostgresDocumentRepository({ query } as DocumentQueryable);
    const change = { action: "version", file: { fileName: "second.pdf", fileUrl: "org/second.pdf",
      fileSize: 456, mimeType: "application/pdf" } } as const;
    expect(await repo.updateDocument(current, change)).toMatchObject({ versionNumber: 2, fileUrl: "org/second.pdf" });
    const [sql, args] = query.mock.calls[0];
    expect(sql).toContain("version_number = $5");
    expect(sql).toContain("for update");
    expect(sql).toContain("insert into document_versions");
    expect(sql).toContain("p.file_url");
    expect(args.slice(0, 6)).toEqual(["doc", "org", "lease", "lease", 1, null]);
    expect(await repo.updateDocument(current, change)).toBeNull();
  });

  it("keys historical lookups by organization and document", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const repo = createPostgresDocumentRepository({ query } as DocumentQueryable);
    expect(await repo.getDocumentVersion("doc", "other", 1)).toBeNull();
    expect(query).toHaveBeenCalledWith(expect.stringContaining("organization_id=$1 and document_id=$2 and version_number=$3"), ["other", "doc", 1]);
  });
});
