import { describe, expect, it } from "vitest";
import {
  invitationSignupTokenFromNext,
  isInvitationSignupNext,
  safeNextPath
} from "./invite-signup";

describe("invite-signup", () => {
  it("accepts only activate next paths with a token", () => {
    expect(isInvitationSignupNext("/activate?token=abc")).toBe(true);
    expect(isInvitationSignupNext("/activate-reseller-admin?token=abc")).toBe(true);
    expect(invitationSignupTokenFromNext("/activate?token=abc")).toBe("abc");
    expect(isInvitationSignupNext("/activate")).toBe(false);
    expect(isInvitationSignupNext("/activate?")).toBe(false);
    expect(isInvitationSignupNext("/activate?token=")).toBe(false);
    expect(isInvitationSignupNext("/account-type")).toBe(false);
    expect(isInvitationSignupNext("/signup?next=/activate")).toBe(false);
  });

  it("rejects unsafe next values", () => {
    expect(safeNextPath("//evil.example")).toBeNull();
    expect(safeNextPath("https://evil.example")).toBeNull();
    expect(safeNextPath("/\\evil.example")).toBeNull();
    expect(safeNextPath("/\t/evil.example")).toBeNull();
    expect(safeNextPath("/activate?token=x")).toBe("/activate?token=x");
  });
});
