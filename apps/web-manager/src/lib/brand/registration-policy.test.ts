import { describe, expect, it } from "vitest";
import {
  canCreateCustomerInvitation,
  canPublicSelfServe,
  registrationModeAllowsInvitation,
  registrationModeAllowsPublic
} from "./registration-policy";

describe("registration-policy", () => {
  it("maps registration modes for public and invitation", () => {
    expect(registrationModeAllowsPublic("public")).toBe(true);
    expect(registrationModeAllowsPublic("both")).toBe(true);
    expect(registrationModeAllowsPublic("invitation_only")).toBe(false);

    expect(registrationModeAllowsInvitation("invitation_only")).toBe(true);
    expect(registrationModeAllowsInvitation("both")).toBe(true);
    expect(registrationModeAllowsInvitation("public")).toBe(false);
    expect(registrationModeAllowsInvitation(null)).toBe(false);
  });

  it("allows invitation create only for active invitation_only/both resellers", () => {
    expect(
      canCreateCustomerInvitation({
        reseller: { customerRegistrationMode: "both", status: "active" }
      })
    ).toBe(true);
    expect(
      canCreateCustomerInvitation({
        reseller: { customerRegistrationMode: "public", status: "active" }
      })
    ).toBe(false);
    expect(
      canCreateCustomerInvitation({
        reseller: { customerRegistrationMode: "invitation_only", status: "suspended" }
      })
    ).toBe(false);
    expect(canCreateCustomerInvitation({ reseller: null })).toBe(false);
  });

  it("allows Haraka-direct self-serve without reseller", () => {
    expect(
      canPublicSelfServe({
        isHarakaDirect: true,
        reseller: null
      })
    ).toBe(true);
  });

  it("allows public reseller mode only when active", () => {
    expect(
      canPublicSelfServe({
        isHarakaDirect: false,
        reseller: {
          customerRegistrationMode: "public",
          status: "active"
        }
      })
    ).toBe(true);

    expect(
      canPublicSelfServe({
        isHarakaDirect: false,
        reseller: {
          customerRegistrationMode: "invitation_only",
          status: "active"
        }
      })
    ).toBe(false);

    expect(
      canPublicSelfServe({
        isHarakaDirect: false,
        reseller: {
          customerRegistrationMode: "public",
          status: "suspended"
        }
      })
    ).toBe(false);
  });
});