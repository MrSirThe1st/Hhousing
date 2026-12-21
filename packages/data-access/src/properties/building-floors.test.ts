import { describe, expect, it, vi } from "vitest";

const property = {
  id: "p", organizationId: "org", propertyType: "multi_unit", name: "Résidence", city: "Kolwezi",
  address: "Rue Test", countryCode: "CD", ownerId: "org", ownerName: "Org", ownerType: "organization",
  upperFloorCount: 2, photoUrls: [], yearBuilt: null
} as const;
const unit = {
  id: "u", organizationId: "org", propertyId: "p", floorNumber: 0, unitNumber: "A",
  currencyCode: "USD", monthlyRentAmount: 100, depositAmount: 0, bedroomCount: null,
  bathroomCount: null, sizeSqm: null, amenities: [], features: []
};

async function setup(migrated: boolean) {
  vi.resetModules();
  const { createPostgresOrganizationPropertyUnitRepository } = await import("./postgres-organization-property-unit.repository");
  const query = vi.fn().mockResolvedValueOnce({ rows: migrated ? [
    { source: "property_col", name: "upper_floor_count" }, { source: "unit_col", name: "floor_number" },
    { source: "property_col", name: "use_class" }, { source: "unit_col", name: "use_class" }
  ] : [] }).mockResolvedValue({ rows: [{
    unit_number: "RDC - Commerce 01", created_at: new Date(), monthly_rent_amount: 100, deposit_amount: 0,
    ...(migrated ? { floor_number: 0, upper_floor_count: 2 } : {})
  }] });
  return { query, repo: createPostgresOrganizationPropertyUnitRepository({ query }) };
}

describe("building floors", () => {
  it("binds numeric floors separately from names, including floor zero", async () => {
    const { query, repo } = await setup(true);
    const result = await repo.createPropertyWithUnits({ property: { ...property, photoUrls: [] }, units: [unit] });
    expect(result.property.upperFloorCount).toBe(2);
    expect(result.units[0]?.floorNumber).toBe(0);
    expect(query.mock.calls[1]?.[1][13]).toBe(2);
    expect(query.mock.calls[2]?.[1][13]).toBe(0);
    await repo.updateUnit({ ...unit, status: "vacant", unitNumber: "Suite", floorNumber: 1 });
    expect(query.mock.calls[3]?.[0]).toContain("floor_number = $8");
    expect(query.mock.calls[3]?.[1].slice(-3)).toEqual(["u", "org", 1]);
    await repo.updateProperty({ ...property, upperFloorCount: 3 });
    expect(query.mock.calls[4]?.[0]).toContain("upper_floor_count = $11");
    expect(query.mock.calls[4]?.[1].slice(-3)).toEqual(["p", "org", 3]);
  });

  it("never guesses a floor from a legacy name or discards structured writes", async () => {
    const { repo } = await setup(false);
    await expect(repo.createUnit(unit)).rejects.toThrow("FLOOR_SCHEMA_NOT_READY");
    expect((await repo.getUnitById("u", "org"))?.floorNumber).toBeNull();
  });
});
