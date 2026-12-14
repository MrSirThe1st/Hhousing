import { describe, expect, it } from "vitest";
import { canTransitionSubscriptionStatus } from "./subscription-transitions";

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
