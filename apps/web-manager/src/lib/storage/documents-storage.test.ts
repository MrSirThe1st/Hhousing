import { describe, expect, it } from "vitest";
import {
  assertObjectPathInOrganization,
  extractStorageObjectPath,
  PUBLIC_MEDIA_BUCKET,
  toStoredDocumentsRef
} from "./documents-storage-paths";
import {
  buildPublicMediaAvatarPath,
  buildPublicObjectUrl,
  isAuthorizedPublicMediaWritePath
} from "./public-media";

describe("documents-storage path helpers", () => {
  it("extracts paths from public and authenticated Supabase URLs", () => {
    expect(
      extractStorageObjectPath(
        "https://limhbsmlftgiaqxpoxkf.supabase.co/storage/v1/object/public/documents/org_1/lease/lease_1/file.pdf"
      )
    ).toBe("org_1/lease/lease_1/file.pdf");

    expect(
      extractStorageObjectPath(
        "https://example.supabase.co/storage/v1/object/authenticated/documents/org_1/a.pdf?token=abc"
      )
    ).toBe("org_1/a.pdf");
  });

  it("accepts raw object paths and storage:// refs", () => {
    expect(extractStorageObjectPath("org_1/tenant/t1/id.jpg")).toBe("org_1/tenant/t1/id.jpg");
    expect(extractStorageObjectPath("storage://documents/org_1/x.pdf")).toBe("org_1/x.pdf");
    expect(toStoredDocumentsRef("/org_1/x.pdf")).toBe("org_1/x.pdf");
  });

  it("enforces organization path prefix", () => {
    expect(assertObjectPathInOrganization("org_1/lease/a.pdf", "org_1")).toBe(true);
    expect(assertObjectPathInOrganization("org_2/lease/a.pdf", "org_1")).toBe(false);
  });

  it("extracts public-media paths and builds public CDN URLs", () => {
    expect(
      extractStorageObjectPath(
        "https://example.supabase.co/storage/v1/object/public/public-media/org_1/branding/logo.png",
        PUBLIC_MEDIA_BUCKET
      )
    ).toBe("org_1/branding/logo.png");

    const previous = process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    expect(buildPublicObjectUrl(PUBLIC_MEDIA_BUCKET, "org_1/branding/logo.png")).toBe(
      "https://example.supabase.co/storage/v1/object/public/public-media/org_1/branding/logo.png"
    );
    process.env.NEXT_PUBLIC_SUPABASE_URL = previous;
  });

  it("authorizes public-media write paths by org membership or own avatar (0070)", () => {
    expect(
      isAuthorizedPublicMediaWritePath("org_a/branding/logo.png", {
        organizationIds: ["org_a"],
        userId: "user_1"
      })
    ).toBe(true);
    expect(
      isAuthorizedPublicMediaWritePath("org_b/listing-media/unit_1/cover.png", {
        organizationIds: ["org_a"],
        userId: "user_1"
      })
    ).toBe(false);
    expect(
      isAuthorizedPublicMediaWritePath("org_a/secrets/x.png", {
        organizationIds: ["org_a"],
        userId: "user_1"
      })
    ).toBe(false);
    expect(
      isAuthorizedPublicMediaWritePath("users/user_1/avatar/a.png", {
        organizationIds: ["org_a"],
        userId: "user_1"
      })
    ).toBe(true);
    expect(buildPublicMediaAvatarPath("user_1", "a.png")).toMatch(/^users\/user_1\/avatar\/\d+-a\.png$/);
    expect(
      isAuthorizedPublicMediaWritePath("users/user_2/avatar/x.png", {
        organizationIds: ["org_a"],
        userId: "user_1"
      })
    ).toBe(false);
  });
});
