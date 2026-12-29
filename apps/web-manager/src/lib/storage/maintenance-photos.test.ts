import { beforeEach, describe, expect, it, vi } from "vitest";

const { createSignedStorageUrlMock } = vi.hoisted(() => ({
  createSignedStorageUrlMock: vi.fn()
}));

vi.mock("./documents-storage", async () => {
  const actual = await vi.importActual<typeof import("./documents-storage")>("./documents-storage");
  return {
    ...actual,
    createSignedStorageUrl: createSignedStorageUrlMock
  };
});

import { resolveAccessibleMaintenancePhotoUrls } from "./maintenance-photos";
import { isOwnedOrganizationMaintenancePhoto } from "./maintenance-photo-scope";

describe("resolveAccessibleMaintenancePhotoUrls", () => {
  beforeEach(() => {
    createSignedStorageUrlMock.mockReset();
    createSignedStorageUrlMock.mockImplementation(async ({ objectPath }: { objectPath: string }) => (
      `https://signed.example/${objectPath}`
    ));
  });

  it("signs organization-scoped maintenance photos and drops foreign paths", async () => {
    const signed = await resolveAccessibleMaintenancePhotoUrls(
      [
        "org-1/maintenance/user-1/1710000000-abc.jpg",
        "org-2/maintenance/user-1/other.jpg",
        "user-1/legacy.jpg"
      ],
      "org-1"
    );

    expect(signed).toEqual(["https://signed.example/org-1/maintenance/user-1/1710000000-abc.jpg"]);
    expect(createSignedStorageUrlMock).toHaveBeenCalledTimes(1);
    expect(createSignedStorageUrlMock).toHaveBeenCalledWith({
      bucket: "maintenance-photos",
      objectPath: "org-1/maintenance/user-1/1710000000-abc.jpg",
      expiresInSeconds: 3600
    });
  });

  it("treats only the caller folder as an owned tenant attachment", () => {
    expect(isOwnedOrganizationMaintenancePhoto(
      "org-1/maintenance/user-1/1710000000-abc.jpg",
      "org-1",
      "user-1"
    )).toBe(true);
    expect(isOwnedOrganizationMaintenancePhoto(
      "org-1/maintenance/user-2/1710000000-abc.jpg",
      "org-1",
      "user-1"
    )).toBe(false);
  });
});
