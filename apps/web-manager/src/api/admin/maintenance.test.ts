import { describe, expect, it, vi } from "vitest";
import type { AuthSession } from "@hhousing/api-contracts";
import type { PlatformMaintenanceRepository } from "@hhousing/data-access";
import {
  getMaintenanceSnapshotHandler,
  patchMaintenanceHandler
} from "./maintenance";

const platformAdminSession = {
  userId: "11111111-1111-1111-1111-111111111111",
  role: "platform_admin",
  organizationId: null,
  capabilities: { canOwnProperties: false },
  memberships: []
} as AuthSession;

const operatorSession = {
  userId: "22222222-2222-2222-2222-222222222222",
  role: "landlord",
  organizationId: "org-1",
  capabilities: { canOwnProperties: true },
  memberships: []
} as AuthSession;

function makeRepo(
  overrides: Partial<PlatformMaintenanceRepository> = {}
): PlatformMaintenanceRepository {
  return {
    getSnapshot: vi.fn().mockResolvedValue({
      global: {
        enabled: false,
        messageFr: null,
        updatedAtIso: null,
        updatedByUserId: null
      },
      brands: [
        {
          brandId: "brand_haraka",
          slug: "haraka",
          displayName: "Haraka Property",
          enabled: false,
          messageFr: null,
          status: "active"
        }
      ]
    }),
    setGlobalMaintenance: vi.fn().mockResolvedValue({
      enabled: true,
      messageFr: "Maintenance globale",
      updatedAtIso: "2026-12-15T00:00:00.000Z",
      updatedByUserId: platformAdminSession.userId
    }),
    setBrandMaintenance: vi.fn().mockResolvedValue({
      brandId: "brand_orbit_synthetic",
      slug: "orbit-synthetic",
      displayName: "Orbit",
      enabled: true,
      messageFr: "Orbit en pause",
      status: "active"
    }),
    lookupHostMaintenance: vi.fn(),
    ...overrides
  };
}

describe("admin maintenance handlers", () => {
  it("rejects non–platform-admin reads", async () => {
    const result = await getMaintenanceSnapshotHandler(operatorSession, {
      maintenanceRepository: makeRepo(),
      createPlatformAuditLog: vi.fn(),
      createId: () => "id-1"
    });
    expect(result.status).toBe(403);
  });

  it("returns snapshot for platform admin", async () => {
    const result = await getMaintenanceSnapshotHandler(platformAdminSession, {
      maintenanceRepository: makeRepo(),
      createPlatformAuditLog: vi.fn(),
      createId: () => "id-1"
    });
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  it("enables global maintenance and audits", async () => {
    const createPlatformAuditLog = vi.fn();
    const repo = makeRepo();
    const result = await patchMaintenanceHandler(
      platformAdminSession,
      { scope: "global", enabled: true, messageFr: "Maintenance globale" },
      {
        maintenanceRepository: repo,
        createPlatformAuditLog,
        createId: () => "audit-1"
      }
    );
    expect(result.status).toBe(200);
    expect(repo.setGlobalMaintenance).toHaveBeenCalled();
    expect(createPlatformAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ actionKey: "maintenance.global.enable" })
    );
  });

  it("enables brand maintenance", async () => {
    const repo = makeRepo();
    const result = await patchMaintenanceHandler(
      platformAdminSession,
      {
        scope: "brand",
        brandId: "brand_orbit_synthetic",
        enabled: true,
        messageFr: "Orbit en pause"
      },
      {
        maintenanceRepository: repo,
        createPlatformAuditLog: vi.fn(),
        createId: () => "audit-2"
      }
    );
    expect(result.status).toBe(200);
    expect(repo.setBrandMaintenance).toHaveBeenCalledWith(
      expect.objectContaining({ brandId: "brand_orbit_synthetic", enabled: true })
    );
  });

  it("surfaces missing schema as 503", async () => {
    const result = await getMaintenanceSnapshotHandler(platformAdminSession, {
      maintenanceRepository: makeRepo({
        getSnapshot: vi.fn().mockRejectedValue(new Error("MAINTENANCE_SCHEMA_UNAVAILABLE"))
      }),
      createPlatformAuditLog: vi.fn(),
      createId: () => "id-1"
    });
    expect(result.status).toBe(503);
  });
});
