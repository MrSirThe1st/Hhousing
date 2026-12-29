import { describe, expect, it, vi } from "vitest";
import { teamInviteUrl } from "./team-invite-url";

const { resolve, getOrganizationById } = vi.hoisted(() => ({
  resolve: vi.fn(), getOrganizationById: vi.fn()
}));
vi.mock("./resolve-request-brand", () => ({ getRequestBrandResolution: resolve }));
vi.mock("@hhousing/data-access", () => ({
  createOrganizationPropertyUnitRepositoryFromEnv: () => ({ success: true, data: { getOrganizationById } })
}));

const session = {
  role: "operator" as const, userId: "op", organizationId: "org", memberships: [],
  capabilities: { canOwnProperties: false }
};
describe("trusted team invitation hosts", () => {
  it.each(["haraka", "orbit"])("uses the configured %s domain only for matching organizations", async slug => {
    const id = "brand_" + slug;
    resolve.mockResolvedValue({ success: true, host: { brandId: id, hostname: slug + ".example.test" }, brand: { id, appBaseUrl: "https://" + slug + ".example.test/other" } });
    getOrganizationById.mockResolvedValue({ status: "active", brandId: id });
    expect(await teamInviteUrl(session)).toBe("https://" + slug + ".example.test/team-invite");
    getOrganizationById.mockResolvedValue({ status: "active", brandId: "other" });
    expect(await teamInviteUrl(session)).toBeNull();
  });
  it("retains the allowlisted Orbit hostname even when the configured local base uses localhost", async () => {
    getOrganizationById.mockResolvedValue({ status: "active", brandId: "orbit" });
    resolve.mockResolvedValue({ success: true, brand: { id: "orbit", appBaseUrl: "http://localhost:3010" },
      host: { brandId: "orbit", hostname: "orbit.localhost", environment: "development" } });
    expect(await teamInviteUrl(session)).toBe("http://orbit.localhost:3010/team-invite");
  });
  it("rejects unknown hosts and unsafe host records", async () => {
    getOrganizationById.mockResolvedValue({ status: "active", brandId: "orbit" });
    resolve.mockResolvedValue({ success: false });
    expect(await teamInviteUrl(session)).toBeNull();
    for (const hostname of ["user@example.test", "http://example.test", "example.test/path"]) {
      resolve.mockResolvedValue({ success: true, brand: { id: "orbit" }, host: { hostname, brandId: "orbit" } });
      expect(await teamInviteUrl(session)).toBeNull();
    }
  });
});
