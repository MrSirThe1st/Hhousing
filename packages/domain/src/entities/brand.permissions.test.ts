import { describe, expect, it } from "vitest";
import {
  resellerAdminHasPermission,
  normalizeResellerAdminPermissions
} from "./brand.types";

describe("reseller admin permissions", () => {
  it("grants every permission to the principal", () => {
    expect(
      resellerAdminHasPermission({
        isPrincipal: true,
        permissions: normalizeResellerAdminPermissions({}),
        permission: "settings"
      })
    ).toBe(true);
  });

  it("denies a missing permission for a non-principal administrator", () => {
    expect(
      resellerAdminHasPermission({
        isPrincipal: false,
        permissions: normalizeResellerAdminPermissions({ commercial: true }),
        permission: "admins"
      })
    ).toBe(false);
  });
});
