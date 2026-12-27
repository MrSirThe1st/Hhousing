import { describe, expect, it } from "vitest";
import {
  classifyMaintenancePath,
  resolveEffectiveMaintenance,
  shouldBypassMaintenanceGate
} from "./maintenance-policy";

describe("classifyMaintenancePath", () => {
  it("allows admin, auth, webhooks and cron", () => {
    expect(classifyMaintenancePath("/admin")).toBe("allow");
    expect(classifyMaintenancePath("/admin/maintenance")).toBe("allow");
    expect(classifyMaintenancePath("/api/admin/maintenance")).toBe("allow");
    expect(classifyMaintenancePath("/login")).toBe("allow");
    expect(classifyMaintenancePath("/signup")).toBe("allow");
    expect(classifyMaintenancePath("/account-type")).toBe("allow");
    expect(classifyMaintenancePath("/onboarding")).toBe("allow");
    expect(classifyMaintenancePath("/activate")).toBe("allow");
    expect(classifyMaintenancePath("/activate-reseller-admin")).toBe("allow");
    expect(classifyMaintenancePath("/api/auth/create-account")).toBe("allow");
    expect(classifyMaintenancePath("/api/auth/reseller-invitations/validate")).toBe("allow");
    expect(classifyMaintenancePath("/auth/callback")).toBe("allow");
    expect(classifyMaintenancePath("/api/webhooks/whatsapp")).toBe("allow");
    expect(classifyMaintenancePath("/api/internal/payments/update-overdue")).toBe(
      "allow"
    );
    expect(classifyMaintenancePath("/maintenance")).toBe("allow");
    expect(classifyMaintenancePath("/api/mobile/auth/login")).toBe("allow");
    expect(classifyMaintenancePath("/tenant/activate")).toBe("allow");
    expect(classifyMaintenancePath("/.well-known/assetlinks.json")).toBe("allow");
    expect(classifyMaintenancePath("/.well-known/apple-app-site-association")).toBe("allow");
    expect(classifyMaintenancePath("/api/mobile/invitations/validate")).toBe("allow");
    expect(classifyMaintenancePath("/api/mobile/invitations/accept")).toBe("allow");
    expect(classifyMaintenancePath("/api/mobile/invitations/other")).toBe("api");
  });

  it("classifies operator APIs as api and dashboards as page", () => {
    expect(classifyMaintenancePath("/api/leases")).toBe("api");
    expect(classifyMaintenancePath("/api/mobile/payments")).toBe("api");
    expect(classifyMaintenancePath("/dashboard")).toBe("page");
    expect(classifyMaintenancePath("/reports/finance/print")).toBe("page");
    expect(classifyMaintenancePath("/owner-portal/reports/print")).toBe("page");
    expect(classifyMaintenancePath("/reseller")).toBe("page");
    expect(classifyMaintenancePath("/")).toBe("page");
  });
});

describe("resolveEffectiveMaintenance", () => {
  it("is inactive when both flags off", () => {
    const state = resolveEffectiveMaintenance({
      globalEnabled: false,
      globalMessageFr: null,
      brandEnabled: false,
      brandMessageFr: null,
      brandId: "brand_haraka",
      brandDisplayName: "Haraka",
      brandPrimaryColor: "#0063FE",
      brandLogoUrl: null,
      brandSupportEmail: null
    });
    expect(state.active).toBe(false);
    expect(state.scope).toBe("none");
  });

  it("prefers brand message when brand maintenance is on", () => {
    const state = resolveEffectiveMaintenance({
      globalEnabled: true,
      globalMessageFr: "Global FR",
      brandEnabled: true,
      brandMessageFr: "Orbit FR",
      brandId: "brand_orbit_synthetic",
      brandDisplayName: "Orbit",
      brandPrimaryColor: "#0F766E",
      brandLogoUrl: null,
      brandSupportEmail: "support@example.com"
    });
    expect(state.active).toBe(true);
    expect(state.scope).toBe("global_and_brand");
    expect(state.messageFr).toBe("Orbit FR");
  });

  it("uses global message when only global is on", () => {
    const state = resolveEffectiveMaintenance({
      globalEnabled: true,
      globalMessageFr: "Global FR",
      brandEnabled: false,
      brandMessageFr: "Ignored",
      brandId: "brand_haraka",
      brandDisplayName: "Haraka",
      brandPrimaryColor: "#0063FE",
      brandLogoUrl: null,
      brandSupportEmail: null
    });
    expect(state.messageFr).toBe("Global FR");
    expect(state.scope).toBe("global");
  });
});

describe("shouldBypassMaintenanceGate", () => {
  it("allows platform admins and explicit bypass users only", () => {
    expect(
      shouldBypassMaintenanceGate({ isPlatformAdmin: true, isMaintenanceBypassUser: false })
    ).toBe(true);
    expect(
      shouldBypassMaintenanceGate({ isPlatformAdmin: false, isMaintenanceBypassUser: true })
    ).toBe(true);
    expect(
      shouldBypassMaintenanceGate({ isPlatformAdmin: true, isMaintenanceBypassUser: true })
    ).toBe(true);
    expect(
      shouldBypassMaintenanceGate({ isPlatformAdmin: false, isMaintenanceBypassUser: false })
    ).toBe(false);
  });
});
