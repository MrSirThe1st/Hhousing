import { describe, expect, it } from "vitest";
import { resolvePostLoginPath } from "./list-authorized-workspaces";

describe("resolvePostLoginPath", () => {
  it("honors a safe invitation next path", () => {
    expect(
      resolvePostLoginPath(
        [{ kind: "operator", href: "/dashboard", label: "Gestion immobilière" }],
        "/activate?token=abc"
      )
    ).toBe("/activate?token=abc");
  });

  it("redirects a single workspace directly", () => {
    expect(
      resolvePostLoginPath([
        { kind: "owner", href: "/owner-portal/dashboard", label: "Portail propriétaire" }
      ])
    ).toBe("/owner-portal/dashboard");
  });

  it("sends two or more workspaces to the picker", () => {
    expect(
      resolvePostLoginPath([
        { kind: "platform", href: "/admin", label: "Administration plateforme" },
        { kind: "operator", href: "/dashboard", label: "Gestion immobilière" }
      ])
    ).toBe("/select-workspace");
  });
});
