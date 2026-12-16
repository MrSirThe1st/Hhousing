import { describe, expect, it } from "vitest";
import { initialCommercialSubscriptionStatus } from "../entities/brand.types";
import { canTransitionSubscriptionStatus } from "./subscription-transitions";

describe("initialCommercialSubscriptionStatus", () => {
  it("grants active commercial access for invite and default public packages only", () => {
    expect(
      initialCommercialSubscriptionStatus({
        source: "invite",
        packageStatus: "active",
        packageIsDefault: false
      })
    ).toBe("active");
    expect(
      initialCommercialSubscriptionStatus({
        source: "public_registration",
        packageStatus: "active",
        packageIsDefault: true
      })
    ).toBe("active");
  });

  it("rejects inactive packages and non-default public grants", () => {
    expect(() =>
      initialCommercialSubscriptionStatus({
        source: "invite",
        packageStatus: "retired",
        packageIsDefault: true
      })
    ).toThrow("COMMERCIAL_PACKAGE_NOT_ACTIVE");
    expect(() =>
      initialCommercialSubscriptionStatus({
        source: "public_registration",
        packageStatus: "active",
        packageIsDefault: false
      })
    ).toThrow("PUBLIC_REGISTRATION_REQUIRES_DEFAULT_PACKAGE");
  });
});

describe("canTransitionSubscriptionStatus", () => {
  it("allows no-op same-status transitions for both actors", () => {
    expect(
      canTransitionSubscriptionStatus({
        from: "active",
        to: "active",
        actor: "reseller_admin"
      })
    ).toBe(true);
    expect(
      canTransitionSubscriptionStatus({
        from: "pending_activation",
        to: "pending_activation",
        actor: "platform_admin"
      })
    ).toBe(true);
  });

  it("allows reseller_admin commercial transitions", () => {
    expect(
      canTransitionSubscriptionStatus({
        from: "active",
        to: "past_due",
        actor: "reseller_admin"
      })
    ).toBe(true);
    expect(
      canTransitionSubscriptionStatus({
        from: "past_due",
        to: "active",
        actor: "reseller_admin"
      })
    ).toBe(true);
    expect(
      canTransitionSubscriptionStatus({
        from: "suspended",
        to: "cancelled",
        actor: "reseller_admin"
      })
    ).toBe(true);
  });

  it("blocks reseller_admin from activating pending_activation", () => {
    expect(
      canTransitionSubscriptionStatus({
        from: "pending_activation",
        to: "active",
        actor: "reseller_admin"
      })
    ).toBe(false);
  });

  it("allows platform_admin to activate from pending_activation", () => {
    expect(
      canTransitionSubscriptionStatus({
        from: "pending_activation",
        to: "active",
        actor: "platform_admin"
      })
    ).toBe(true);
  });

  it("blocks transitions out of cancelled", () => {
    expect(
      canTransitionSubscriptionStatus({
        from: "cancelled",
        to: "active",
        actor: "platform_admin"
      })
    ).toBe(false);
    expect(
      canTransitionSubscriptionStatus({
        from: "cancelled",
        to: "active",
        actor: "reseller_admin"
      })
    ).toBe(false);
  });
});
