import { describe, expect, it } from "vitest";
import { decideDocumentExport } from "./load-portability-export";
import { ExportLimitError, buildPortabilityZip } from "./portability-package";
import {
  canonicalMaintenancePhotoKey,
  decideMaintenancePhotoExport,
  maintenancePhotoKeysContest
} from "../../lib/storage/maintenance-photo-scope";
import { crc32 } from "./stored-zip";

describe("portability package", () => {
  it("builds a zip whose manifest keeps the attachment path", () => {
    const zip = buildPortabilityZip({
      manifest: {
        organizationId: "org_a",
        documents: [{ id: "doc_1", attachmentType: "lease", attachmentId: "lse_1" }],
        invoices: [{ id: "inv_1", currencyCode: "USD", totalAmount: 250 }]
      },
      files: [{ id: "doc_1", path: "files/documents/doc_1-bail.pdf", bytes: new Uint8Array([1, 2, 3]) }]
    });
    const text = new TextDecoder().decode(zip);
    expect(text).toContain("manifest.json");
    expect(text).toContain("files/documents/doc_1-bail.pdf");
    expect(text).toContain("org_a");
    expect(crc32(new Uint8Array([1, 2, 3]))).toBeGreaterThan(0);
  });

  it("withholds a user folder shared by two organizations", () => {
    const sharedUser = "user-in-org-a-and-org-b";
    const decision = decideMaintenancePhotoExport({
      objectPath: `${sharedUser}/1710000000-abc.jpg`,
      organizationId: "org-a",
      referencedByOtherOrganization: true
    });
    expect(decision.action).toBe("withhold");
  });

  it("withholds a user folder even when only this organization stores it", () => {
    const decision = decideMaintenancePhotoExport({
      objectPath: "user-in-org-a-and-org-b/1710000000-abc.jpg",
      organizationId: "org-a",
      referencedByOtherOrganization: false
    });
    expect(decision.action).toBe("withhold");
  });

  it("includes a photo only when the path is under this organization and no other organization stores it", () => {
    const decision = decideMaintenancePhotoExport({
      objectPath: "org-a/maintenance/user-in-org-a-and-org-b/1710000000-abc.jpg",
      organizationId: "org-a",
      referencedByOtherOrganization: false
    });
    expect(decision).toEqual({
      action: "include",
      objectPath: "org-a/maintenance/user-in-org-a-and-org-b/1710000000-abc.jpg"
    });
  });

  it("rejects an organization path that another organization also stores", () => {
    const decision = decideMaintenancePhotoExport({
      objectPath: "org-a/maintenance/user-in-org-a-and-org-b/1710000000-abc.jpg",
      organizationId: "org-a",
      referencedByOtherOrganization: true
    });
    expect(decision.action).toBe("reject");
  });

  it("treats equivalent stored strings as the same object and rejects the export", () => {
    const raw = "org-a/maintenance/user-in-org-a-and-org-b/photo a.jpg";
    const encoded = "org-a/maintenance/user-in-org-a-and-org-b/photo%20a.jpg";
    const storageRef = "storage://maintenance-photos/org-a/maintenance/user-in-org-a-and-org-b/photo%20a.jpg";
    const signedUrl = "https://example.supabase.co/storage/v1/object/sign/maintenance-photos/org-a/maintenance/user-in-org-a-and-org-b/photo%20a.jpg?token=abc";
    const canonical = "org-a/maintenance/user-in-org-a-and-org-b/photo a.jpg";
    expect(canonicalMaintenancePhotoKey(raw)).toBe(canonical);
    expect(canonicalMaintenancePhotoKey(encoded)).toBe(canonical);
    expect(canonicalMaintenancePhotoKey(storageRef)).toBe(canonical);
    expect(canonicalMaintenancePhotoKey(signedUrl)).toBe(canonical);
    expect(maintenancePhotoKeysContest(raw, signedUrl)).toBe(true);
    expect(maintenancePhotoKeysContest(encoded, storageRef)).toBe(true);
    const decision = decideMaintenancePhotoExport({
      objectPath: canonicalMaintenancePhotoKey(signedUrl),
      organizationId: "org-a",
      referencedByOtherOrganization: maintenancePhotoKeysContest(raw, signedUrl)
    });
    expect(decision.action).toBe("reject");
  });

  it("does not treat a user-prefix URL as the organization-scoped object", () => {
    const organizationKey = "org-a/maintenance/user-shared/photo.jpg";
    const userPrefixUrl = "https://example.supabase.co/storage/v1/object/authenticated/maintenance-photos/user-shared/photo.jpg";
    expect(maintenancePhotoKeysContest(organizationKey, userPrefixUrl)).toBe(false);
    expect(canonicalMaintenancePhotoKey(userPrefixUrl)).toBe("user-shared/photo.jpg");
  });

  it("rejects a path that traverses out of the organization folder", () => {
    const decision = decideMaintenancePhotoExport({
      objectPath: "org-a/maintenance/../org-b/secret.jpg",
      organizationId: "org-a",
      referencedByOtherOrganization: false
    });
    expect(decision.action).toBe("reject");
  });

  it("withholds a synthetic document URL that is not a storage object", () => {
    expect(decideDocumentExport("https://seed.demo/documents/bail.pdf", "seed_org_01")).toEqual({
      action: "withhold",
      reason: "document_path_missing"
    });
  });

  it("includes a supported organization document path", () => {
    expect(decideDocumentExport("seed_org_01/leases/bail.pdf", "seed_org_01")).toEqual({
      action: "include",
      objectPath: "seed_org_01/leases/bail.pdf"
    });
    expect(
      decideDocumentExport(
        "https://example.supabase.co/storage/v1/object/sign/documents/seed_org_01/leases/bail.pdf?token=abc",
        "seed_org_01"
      )
    ).toEqual({
      action: "include",
      objectPath: "seed_org_01/leases/bail.pdf"
    });
  });

  it("rejects a document path outside the organization", () => {
    expect(decideDocumentExport("seed_org_02/leases/bail.pdf", "seed_org_01")).toEqual({
      action: "reject",
      reason: "document_path_outside_org"
    });
    expect(decideDocumentExport("seed_org_01/../seed_org_02/bail.pdf", "seed_org_01")).toEqual({
      action: "reject",
      reason: "document_path_outside_org"
    });
  });

  it("refuses an export that would exceed the byte cap", () => {
    expect(() => buildPortabilityZip({
      manifest: { organizationId: "org_a" },
      files: [{ id: "big", path: "files/documents/big.bin", bytes: new Uint8Array(41 * 1024 * 1024) }]
    })).toThrow(ExportLimitError);
  });
});
