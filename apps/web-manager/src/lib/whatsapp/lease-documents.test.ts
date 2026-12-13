import { describe, expect, it, vi } from "vitest";
import { buildLeasePropertyLabel, resolveLeaseDocumentsLink } from "./lease-documents";

describe("buildLeasePropertyLabel", () => {
  it("includes unit number when available", () => {
    expect(buildLeasePropertyLabel({
      propertyName: "Résidence Les Palmiers",
      unitNumber: "12B"
    })).toBe("Résidence Les Palmiers - unité 12B");
  });

  it("falls back when property name is missing", () => {
    expect(buildLeasePropertyLabel({
      propertyName: null,
      unitNumber: "12B"
    })).toBe("Votre logement - unité 12B");
  });
});

describe("resolveLeaseDocumentsLink", () => {
  it("returns the first non-empty document URL when signing is unavailable", async () => {
    await expect(resolveLeaseDocumentsLink([
      { fileUrl: "" },
      { fileUrl: "https://example.com/bail.pdf" },
      { fileUrl: "https://example.com/rules.pdf" }
    ])).resolves.toBe("https://example.com/bail.pdf");
  });

  it("returns null when no document URL is available", async () => {
    await expect(resolveLeaseDocumentsLink([{ fileUrl: "   " }])).resolves.toBeNull();
  });

  it("returns a signed URL for Supabase document paths when service signing works", async () => {
    vi.resetModules();
    vi.doMock("../storage/documents-storage", () => ({
      DOCUMENTS_BUCKET: "documents",
      extractStorageObjectPath: () => "org_1/lease/a.pdf",
      createSignedStorageUrl: async () => "https://signed.example/a.pdf"
    }));

    const { resolveLeaseDocumentsLink: resolveFresh } = await import("./lease-documents");
    await expect(
      resolveFresh([
        {
          fileUrl:
            "https://example.supabase.co/storage/v1/object/public/documents/org_1/lease/a.pdf"
        }
      ])
    ).resolves.toBe("https://signed.example/a.pdf");
  });
});
