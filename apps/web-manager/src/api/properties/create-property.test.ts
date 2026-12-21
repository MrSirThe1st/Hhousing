import { describe, expect, it, vi } from "vitest";
import {
  Permission,
  TeamFunctionCode,
  type AuthSession,
  type TeamFunction
} from "@hhousing/api-contracts";
import type { CreateUnitRecordInput, OrganizationPropertyUnitRepository } from "@hhousing/data-access";
import { createProperty } from "./create-property";
import type { TeamPermissionRepository } from "../organizations/permissions";

const operatorSession: AuthSession = {
  userId: "user-1",
  role: "operator",
  organizationId: "org-1",
  capabilities: { canOwnProperties: false },
  memberships: [
    {
      id: "m-1",
      userId: "user-1",
      organizationId: "org-1",
      organizationName: "Org 1",
      role: "operator",
      status: "active",
      capabilities: { canOwnProperties: false },
      createdAtIso: "2026-03-31T00:00:00.000Z"
    }
  ]
};

function createRepositoryMock(): OrganizationPropertyUnitRepository {
  return {
    createOrganization: vi.fn(),
    getOrganizationById: vi.fn(),
    getOrganizationByName: vi.fn(),
    updateOrganization: vi.fn(),
    updateOrganizationPlatformExperience: vi.fn(),
    transferOrganizationPrincipal: vi.fn(),
    createOwner: vi.fn(),
    createOwnerClient: vi.fn(),
    updateOwner: vi.fn(),
    createProperty: vi.fn(),
    createPropertyWithUnits: vi.fn().mockImplementation(async (input) => ({
      property: {
        ...input.property,
        status: "active",
        createdAtIso: "2026-03-31T00:00:00.000Z"
      },
      units: input.units.map((unit: CreateUnitRecordInput) => ({
        ...unit,
        status: "vacant",
        createdAtIso: "2026-03-31T00:00:00.000Z"
      }))
    })),
    createUnit: vi.fn(),
    updateProperty: vi.fn(),
    updateUnit: vi.fn(),
    deleteProperty: vi.fn(),
    deleteUnit: vi.fn(),
    deleteOwner: vi.fn(),
    getOwnerById: vi.fn().mockResolvedValue({
      id: "own-1",
      organizationId: "org-1",
      name: "Client 1",
      ownerType: "client",
      userId: null,
      createdAtIso: "2026-03-31T00:00:00.000Z"
    }),
    getOwnerClientById: vi.fn().mockResolvedValue({
      id: "ocl-1",
      organizationId: "org-1",
      name: "Client 1",
      ownerType: "client",
      userId: null,
      createdAtIso: "2026-03-31T00:00:00.000Z"
    }),
    getPropertyById: vi.fn(),
    getUnitById: vi.fn(),
    listOwners: vi.fn(),
    listOwnerClients: vi.fn(),
    listPropertiesWithUnits: vi.fn(),
    getPortfolioCounts: vi.fn(),
    listPropertyOptions: vi.fn().mockResolvedValue([]),
    listPropertyUnitOptions: vi.fn().mockResolvedValue([])
  };
}

function createTeamFunctionsRepositoryMock(permissions: string[]): TeamPermissionRepository {
  const functions: TeamFunction[] = permissions.map((permission, index) => ({
    id: `func-${index + 1}`,
    organizationId: "org-1",
    functionCode: TeamFunctionCode.LEASING_AGENT,
    displayName: `Function ${index + 1}`,
    description: null,
    permissions: [permission],
    createdAt: new Date("2026-03-31T00:00:00.000Z")
  }));

  return {
    listMemberFunctions: vi.fn().mockResolvedValue(functions)
  };
}

describe("createProperty", () => {
  const building = {
    organizationId: "org-1", ownerId: "own-1", propertyType: "multi_unit",
    name: "Résidence", address: "Rue Test", city: "Kolwezi", countryCode: "CD", upperFloorCount: 2
  };
  const template = { monthlyRentAmount: 500, depositAmount: 0, currencyCode: "USD", unitCount: 2 };
  function submit(body: unknown, repository = createRepositoryMock()) {
    let counter = 0;
    return createProperty({ body, session: operatorSession }, {
      repository, teamFunctionsRepository: createTeamFunctionsRepositoryMock([Permission.MANAGE_PROPERTIES]),
      createId: prefix => `${prefix}-${++counter}`
    });
  }

  it("repeats the template on selected floors including ground", async () => {
    const { body } = await submit({ ...building, unitTemplate: { ...template, floors: [0, 2] } });
    expect(body.success && body.data.property.upperFloorCount).toBe(2);
    expect(body.success && body.data.units.map(unit => unit.floorNumber)).toEqual([0, 0, 2, 2]);
  });

  it.each([[], [0, 0], [-1], [1.5], [3]])("rejects an invalid level selection %j", async (...floors) => {
    const repository = createRepositoryMock();
    const result = await submit({ ...building, unitTemplate: { ...template, floors } }, repository);
    expect(result.status).toBe(400);
    expect(repository.createPropertyWithUnits).not.toHaveBeenCalled();
  });

  it("caps generated units after multiplication", async () => {
    expect((await submit({ ...building, unitTemplate: { ...template, unitCount: 101, floors: [0, 1] } })).status).toBe(400);
  });

  it("keeps a single property independent of building structure", async () => {
    const { body } = await submit({ ...building, upperFloorCount: undefined, propertyType: "single_unit",
      unitTemplate: { ...template, unitCount: 1 } });
    expect(body.success && body.data.units.map(unit => unit.floorNumber)).toEqual([undefined]);
  });

  it("accepts retail upstairs and housing downstairs but rejects unknown floors", async () => {
    const unitTemplates = [
      { ...template, useClass: "residential", sizeSqm: 40, floorNumber: 0 },
      { ...template, useClass: "retail", sizeSqm: 60, floorNumber: 2 }
    ];
    const body = { ...building, useClass: "mixed_use", unitTemplates };
    const result = await submit(body);
    expect(result.body.success && result.body.data.units.map(unit => unit.floorNumber)).toEqual([0, 0, 2, 2]);
    expect((await submit({ ...body, upperFloorCount: 1 })).status).toBe(400);
  });

  it("creates a multi-unit property and shared unit records in one call", async () => {
    const repository = createRepositoryMock();
    let counter = 0;

    const response = await createProperty(
      {
        session: operatorSession,
        body: {
          organizationId: "org-1",
          name: "Residence 24",
          address: "Avenue Test",
          city: "Kinshasa",
          countryCode: "CD",
          ownerId: "own-1",
          propertyType: "multi_unit",
          yearBuilt: 2020,
          photoUrls: ["https://cdn.test/property-1.jpg"],
          unitTemplate: {
            monthlyRentAmount: 500,
            depositAmount: 200,
            currencyCode: "CDF",
            bedroomCount: 2,
            bathroomCount: 1.5,
            sizeSqm: 90,
            amenities: ["Parking"],
            features: ["Balcon"],
            unitCount: 3
          }
        }
      },
      {
        repository,
        teamFunctionsRepository: createTeamFunctionsRepositoryMock([Permission.MANAGE_PROPERTIES]),
        createId: (prefix: string) => `${prefix}-${++counter}`
      }
    );

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    if (!response.body.success) {
      return;
    }

    expect(response.body.data.units).toHaveLength(3);
    expect(response.body.data.units[0]?.unitNumber).toBe("Residence 24 - Unite 1");
    expect(repository.createPropertyWithUnits).toHaveBeenCalledTimes(1);
    expect(repository.createPropertyWithUnits).toHaveBeenCalledWith(
      expect.objectContaining({
        property: expect.objectContaining({
          id: "prp-1",
          propertyType: "multi_unit",
          photoUrls: ["https://cdn.test/property-1.jpg"]
        }),
        units: expect.arrayContaining([
          expect.objectContaining({ id: "unt-2", propertyId: "prp-1", depositAmount: 200 }),
          expect.objectContaining({ id: "unt-3", propertyId: "prp-1", depositAmount: 200 }),
          expect.objectContaining({ id: "unt-4", propertyId: "prp-1", depositAmount: 200 })
        ])
      })
    );
  });

  it("creates mixed-use residential and retail units from independent groups", async () => {
    const repository = createRepositoryMock();
    let counter = 0;

    const response = await createProperty(
      {
        session: operatorSession,
        body: {
          organizationId: "org-1",
          name: "Immeuble Mixte",
          address: "Avenue Test",
          city: "Kinshasa",
          countryCode: "CD",
          ownerId: "own-1",
          propertyType: "multi_unit",
          useClass: "mixed_use",
          unitTemplates: [
            {
              useClass: "residential",
              unitCount: 2,
              monthlyRentAmount: 450,
              depositAmount: 450,
              currencyCode: "USD",
              sizeSqm: 68,
              floorLabel: "Etage 1",
              bedroomCount: 2,
              bathroomCount: 1,
              amenities: ["Parking"],
              features: ["Balcon"]
            },
            {
              useClass: "retail",
              unitCount: 1,
              monthlyRentAmount: 1500,
              depositAmount: 0,
              currencyCode: "CDF",
              sizeSqm: 120,
              floorLabel: "RDC",
              bedroomCount: 3,
              amenities: ["Parking"]
            }
          ]
        }
      },
      {
        repository,
        teamFunctionsRepository: createTeamFunctionsRepositoryMock([Permission.MANAGE_PROPERTIES]),
        createId: (prefix: string) => `${prefix}-${++counter}`
      }
    );

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    if (!response.body.success) {
      return;
    }

    expect(response.body.data.units).toHaveLength(3);
    expect(response.body.data.units.map((unit) => unit.unitNumber)).toEqual([
      "Etage 1 - Logement 01",
      "Etage 1 - Logement 02",
      "RDC - Commerce 01"
    ]);
    expect(repository.createPropertyWithUnits).toHaveBeenCalledWith(
      expect.objectContaining({
        property: expect.objectContaining({
          propertyType: "multi_unit",
          useClass: "mixed_use"
        }),
        units: [
          expect.objectContaining({
            useClass: "residential",
            monthlyRentAmount: 450,
            currencyCode: "USD",
            bedroomCount: 2,
            amenities: ["Parking"]
          }),
          expect.objectContaining({
            useClass: "residential",
            monthlyRentAmount: 450
          }),
          expect.objectContaining({
            useClass: "retail",
            monthlyRentAmount: 1500,
            currencyCode: "CDF",
            bedroomCount: null,
            bathroomCount: null,
            amenities: [],
            features: []
          })
        ]
      })
    );
  });

  it("rejects mixed-use groups that omit commercial units", async () => {
    const repository = createRepositoryMock();

    const response = await createProperty(
      {
        session: operatorSession,
        body: {
          organizationId: "org-1",
          name: "Immeuble Mixte",
          address: "Avenue Test",
          city: "Kinshasa",
          countryCode: "CD",
          ownerId: "own-1",
          propertyType: "multi_unit",
          useClass: "mixed_use",
          unitTemplates: [
            {
              useClass: "residential",
              unitCount: 2,
              monthlyRentAmount: 450,
              depositAmount: 450,
              currencyCode: "USD",
              sizeSqm: 68,
              floorLabel: "Etage 1"
            }
          ]
        }
      },
      {
        repository,
        teamFunctionsRepository: createTeamFunctionsRepositoryMock([Permission.MANAGE_PROPERTIES]),
        createId: (prefix: string) => `${prefix}-1`
      }
    );

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(repository.createPropertyWithUnits).not.toHaveBeenCalled();
  });

  it("rejects unknown owners", async () => {
    const repository = createRepositoryMock();
    vi.mocked(repository.getOwnerById).mockResolvedValue(null);

    const response = await createProperty(
      {
        session: operatorSession,
        body: {
          organizationId: "org-1",
          name: "Villa",
          address: "Boulevard",
          city: "Kinshasa",
          countryCode: "CD",
          ownerId: "missing-owner",
          propertyType: "single_unit",
          unitTemplate: {
            monthlyRentAmount: 300,
            depositAmount: 100,
            currencyCode: "CDF"
          }
        }
      },
      {
        repository,
        teamFunctionsRepository: createTeamFunctionsRepositoryMock([Permission.MANAGE_PROPERTIES]),
        createId: (prefix: string) => `${prefix}-1`
      }
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      code: "NOT_FOUND",
      error: "Owner not found"
    });
    expect(repository.createPropertyWithUnits).not.toHaveBeenCalled();
  });

  it("rejects members without property management permission", async () => {
    const repository = createRepositoryMock();

    const response = await createProperty(
      {
        session: operatorSession,
        body: {
          organizationId: "org-1",
          name: "Residence 24",
          address: "Avenue Test",
          city: "Kinshasa",
          countryCode: "CD",
          ownerId: "own-1",
          propertyType: "single_unit",
          unitTemplate: {
            monthlyRentAmount: 300,
            depositAmount: 100,
            currencyCode: "CDF"
          }
        }
      },
      {
        repository,
        teamFunctionsRepository: createTeamFunctionsRepositoryMock([Permission.VIEW_PROPERTIES]),
        createId: (prefix: string) => `${prefix}-1`
      }
    );

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      code: "FORBIDDEN",
      error: `Missing permission: ${Permission.MANAGE_PROPERTIES}`
    });
    expect(repository.createPropertyWithUnits).not.toHaveBeenCalled();
  });
});