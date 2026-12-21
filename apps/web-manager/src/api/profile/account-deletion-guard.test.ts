import { describe, expect, it } from "vitest";
import {
  accountDeletionDecision,
  accountDeletionRefusalMessage
} from "./account-deletion-guard";
import { canDeleteAuthAccount } from "./account-deletion-protection";

describe("account deletion safeguard", () => {
  it("refuses deletion while the caller is principal of any organization", () => {
    expect(
      accountDeletionDecision({
        principalOrganizationCount: 1,
        isPlatformAdmin: false,
        isResellerAdmin: false
      })
    ).toBe("refuse");
  });

  it("refuses deletion while the caller holds a platform or reseller administrator assignment", () => {
    expect(
      accountDeletionDecision({
        principalOrganizationCount: 0,
        isPlatformAdmin: true,
        isResellerAdmin: false
      })
    ).toBe("refuse");
    expect(
      accountDeletionDecision({
        principalOrganizationCount: 0,
        isPlatformAdmin: false,
        isResellerAdmin: true
      })
    ).toBe("refuse");
  });

  it("allows deletion only after principal transfer and administrator revocation", () => {
    expect(
      accountDeletionDecision({
        principalOrganizationCount: 0,
        isPlatformAdmin: false,
        isResellerAdmin: false
      })
    ).toBe("continue");
  });

  it("explains which authorized workflow must complete first", () => {
    expect(
      accountDeletionRefusalMessage({
        principalOrganizationCount: 1,
        isPlatformAdmin: false,
        isResellerAdmin: false
      })
    ).toMatch(/principal/i);
    expect(
      accountDeletionRefusalMessage({
        principalOrganizationCount: 0,
        isPlatformAdmin: true,
        isResellerAdmin: false
      })
    ).toMatch(/administrateur/i);
  });

  it("keeps Auth while owner-portal access remains", () => {
    expect(
      canDeleteAuthAccount({
        principalOrganizationCount: 0,
        isPlatformAdmin: false,
        isResellerAdmin: false,
        hasOwnerPortalAccess: true
      })
    ).toBe(false);
    expect(
      canDeleteAuthAccount({
        principalOrganizationCount: 0,
        isPlatformAdmin: false,
        isResellerAdmin: false,
        hasOwnerPortalAccess: false
      })
    ).toBe(true);
  });
});
