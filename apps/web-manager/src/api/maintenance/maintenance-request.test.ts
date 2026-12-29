import { describe, expect, it, vi } from "vitest";

vi.mock("../../lib/operator-context", () => ({
  isAccountOwner: vi.fn().mockResolvedValue(true)
}));
import type { MaintenanceRequest } from "@hhousing/domain";
import type { MaintenanceRequestRepository } from "@hhousing/data-access";
import {
  createOperatorMaintenanceRequest,
  createTenantMaintenanceRequest,
  toTenantMaintenanceView,
  updateOperatorMaintenanceRequest
} from "./maintenance-request";

function sampleRequest(overrides: Partial<MaintenanceRequest> = {}): MaintenanceRequest {
  return {
    id: "mnt_1",
    organizationId: "org-1",
    unitId: "unit-1",
    tenantId: "tenant-1",
    title: "Fuite",
    description: "Sous l'évier",
    priority: "high",
    status: "open",
    assignedToName: null,
    internalNotes: "ne pas montrer",
    resolutionNotes: null,
    resolvedAt: null,
    photoUrls: ["https://cdn.example.com/leak.jpg"],
    updatedAtIso: "2026-12-09T00:00:00.000Z",
    createdAtIso: "2026-12-09T00:00:00.000Z",
    ...overrides
  };
}

describe("maintenance requests", () => {
  it("hides internal notes from the tenant view", () => {
    const view = toTenantMaintenanceView(sampleRequest());
    expect(view).not.toHaveProperty("internalNotes");
    expect(view.photoUrls).toEqual(["https://cdn.example.com/leak.jpg"]);
  });

  it("creates a tenant request against the current lease", async () => {
    const stored: { current: MaintenanceRequest | null } = { current: null };
    const repository = {
      async createMaintenanceRequest(input: { unitId: string; tenantId: string | null; photoUrls?: string[] }) {
        stored.current = sampleRequest({
          unitId: input.unitId,
          tenantId: input.tenantId,
          photoUrls: input.photoUrls ?? []
        });
        return stored.current;
      }
    } as unknown as MaintenanceRequestRepository;

    const result = await createTenantMaintenanceRequest(
      { userId: "user-1", organizationId: "org-1" },
      {
        title: "Fuite",
        description: "Sous l'évier",
        priority: "urgent",
        photoUrls: ["org-1/maintenance/user-1/1710000000-abc.jpg"]
      },
      {
        repository,
        leaseRepository: {
          async getCurrentLeaseByTenantAuthUserId() {
            return { unitId: "unit-9", tenantId: "tenant-9" } as never;
          }
        },
        createId: () => "mnt_new"
      }
    );

    expect(result.status).toBe(201);
    expect(stored.current?.unitId).toBe("unit-9");
    expect(stored.current?.tenantId).toBe("tenant-9");
    expect(stored.current?.photoUrls).toEqual(["org-1/maintenance/user-1/1710000000-abc.jpg"]);
  });

  it("creates a tenant request without photos", async () => {
    const stored: { current: MaintenanceRequest | null } = { current: null };
    const repository = {
      async createMaintenanceRequest(input: { unitId: string; tenantId: string | null; photoUrls?: string[] }) {
        stored.current = sampleRequest({
          unitId: input.unitId,
          tenantId: input.tenantId,
          photoUrls: input.photoUrls ?? []
        });
        return stored.current;
      }
    } as unknown as MaintenanceRequestRepository;

    const result = await createTenantMaintenanceRequest(
      { userId: "user-1", organizationId: "org-1" },
      {
        title: "Fuite",
        description: "Sous l'évier",
        priority: "medium"
      },
      {
        repository,
        leaseRepository: {
          async getCurrentLeaseByTenantAuthUserId() {
            return { unitId: "unit-9", tenantId: "tenant-9" } as never;
          }
        },
        createId: () => "mnt_plain"
      }
    );

    expect(result.status).toBe(201);
    expect(stored.current?.photoUrls).toEqual([]);
  });

  it("rejects a tenant request when there is no lease", async () => {
    const result = await createTenantMaintenanceRequest(
      { userId: "user-1", organizationId: "org-1" },
      { title: "Fuite", description: "Sous l'évier" },
      {
        repository: {} as MaintenanceRequestRepository,
        leaseRepository: {
          async getCurrentLeaseByTenantAuthUserId() {
            return null;
          }
        },
        createId: () => "mnt_new"
      }
    );

    expect(result.status).toBe(409);
    expect(result.body.success).toBe(false);
  });

  it("rejects a tenant photo uploaded by another user in the same organization", async () => {
    const result = await createTenantMaintenanceRequest(
      { userId: "user-1", organizationId: "org-1" },
      { title: "Fuite", description: "Sous l'évier", photoUrls: ["org-1/maintenance/user-2/1710000000-abc.jpg"] },
      {
        repository: {} as MaintenanceRequestRepository,
        leaseRepository: {
          async getCurrentLeaseByTenantAuthUserId() {
            return { unitId: "unit-9", tenantId: "tenant-9" } as never;
          }
        },
        createId: () => "mnt_new"
      }
    );
    expect(result.status).toBe(400);
    expect(result.body.success).toBe(false);
  });

  it("rejects a user-scoped photo even when that user belongs to the organization", async () => {
    const result = await createTenantMaintenanceRequest(
      { userId: "user-shared", organizationId: "org-1" },
      { title: "Fuite", description: "Sous l'évier", photoUrls: ["user-shared/1710000000-abc.jpg"] },
      {
        repository: {} as MaintenanceRequestRepository,
        leaseRepository: {
          async getCurrentLeaseByTenantAuthUserId() {
            return { unitId: "unit-9", tenantId: "tenant-9" } as never;
          }
        },
        createId: () => "mnt_new"
      }
    );
    expect(result.status).toBe(400);
  });

  it("rejects a photo that is neither https nor an object path", async () => {
    const result = await createTenantMaintenanceRequest(
      { userId: "user-1", organizationId: "org-1" },
      { title: "Fuite", description: "Sous l'évier", photoUrls: ["file://local"] },
      {
        repository: {} as MaintenanceRequestRepository,
        leaseRepository: {
          async getCurrentLeaseByTenantAuthUserId() {
            return { unitId: "unit-9", tenantId: "tenant-9" } as never;
          }
        },
        createId: () => "mnt_new"
      }
    );

    expect(result.status).toBe(400);
  });

  it("accepts maintenance photo object paths for private-bucket uploads", async () => {
    const stored: { current: { photoUrls: string[] } | null } = { current: null };
    const result = await createTenantMaintenanceRequest(
      { userId: "user-1", organizationId: "org-1" },
      {
        title: "Fuite",
        description: "Sous l'évier",
        photoUrls: ["org-1/maintenance/user-1/1710000000-abc.jpg"]
      },
      {
        repository: {
          async createMaintenanceRequest(input: { title: string; description: string; photoUrls?: string[] }) {
            stored.current = { photoUrls: input.photoUrls ?? [] };
            return {
              id: "mnt_new",
              organizationId: "org-1",
              unitId: "unit-9",
              tenantId: "tenant-9",
              title: input.title,
              description: input.description,
              status: "open",
              priority: "normal",
              photoUrls: input.photoUrls ?? [],
              createdAtIso: "2026-01-01T00:00:00.000Z",
              updatedAtIso: "2026-01-01T00:00:00.000Z"
            } as never;
          }
        } as unknown as MaintenanceRequestRepository,
        leaseRepository: {
          async getCurrentLeaseByTenantAuthUserId() {
            return { unitId: "unit-9", tenantId: "tenant-9" } as never;
          }
        },
        createId: () => "mnt_new"
      }
    );

    expect(result.status).toBe(201);
    expect(stored.current?.photoUrls).toEqual(["org-1/maintenance/user-1/1710000000-abc.jpg"]);
  });

  it("resolves an operator request and records resolvedAt", async () => {
    const updated = sampleRequest({
      status: "resolved",
      resolutionNotes: "Joint remplacé",
      resolvedAt: "2026-12-16T12:00:00.000Z"
    });
    const updatedInput: { status?: string } = {};
    const repository = {
      getMaintenanceRequestById: async () => sampleRequest(),
      updateMaintenanceRequest: async (input: { status?: string }) => {
        updatedInput.status = input.status;
        return updated;
      },
      listMaintenanceRequestTimeline: async () => []
    } as unknown as MaintenanceRequestRepository;
    const result = await updateOperatorMaintenanceRequest(
      {
        session: {
          userId: "user-1",
          role: "operator",
          organizationId: "org-1",
          capabilities: { canOwnProperties: true },
          memberships: [
            {
              id: "mem-1",
              userId: "user-1",
              organizationId: "org-1",
              organizationName: "Org One",
              role: "operator",
              status: "active",
              capabilities: { canOwnProperties: true },
              createdAtIso: "2026-01-01T00:00:00.000Z"
            }
          ]
        },
        requestId: "mnt_1",
        body: { status: "resolved", resolutionNotes: "Joint remplacé" },
        unitAllowed: () => true
      },
      {
        repository,
        teamFunctionsRepository: { listMemberFunctions: async () => [] },
        createId: () => "evt_1"
      }
    );
    expect(result.status).toBe(200);
    if (!result.body.success) {
      throw new Error(result.body.error);
    }
    expect(result.body.data.status).toBe("resolved");
    expect(result.body.data.resolvedAt).toBe("2026-12-16T12:00:00.000Z");
    expect(updatedInput.status).toBe("resolved");
  });

  it("rejects an operator request for a unit outside the portfolio", async () => {
    const result = await createOperatorMaintenanceRequest(
      {
        session: {
          userId: "user-1",
          role: "operator",
          organizationId: "org-1",
          capabilities: { canOwnProperties: true },
          memberships: [
            {
              id: "mem-1",
              userId: "user-1",
              organizationId: "org-1",
              organizationName: "Org One",
              role: "operator",
              status: "active",
              capabilities: { canOwnProperties: true },
              createdAtIso: "2026-01-01T00:00:00.000Z"
            }
          ]
        },
        body: {
          unitId: "unit-other",
          title: "Serrure",
          description: "Ne ferme plus"
        },
        unitAllowed: () => false,
        tenantAllowed: () => false
      },
      {
        repository: {} as MaintenanceRequestRepository,
        teamFunctionsRepository: { listMemberFunctions: async () => [] },
        createId: () => "mnt_new"
      }
    );

    expect(result.status).toBe(404);
  });
});
