import { describe, expect, it } from "vitest";
import {
  highestAssignedFloor,
  buildMixedUseUnitNumber,
  defaultMixedUseGroups,
  expandMixedUseUnitGroups,
  sumPotentialRentByCurrency,
  toCreatePropertyUnitGroups,
  validateMixedUseGroups
} from "./mixed-use-unit-groups";

describe("mixed-use unit groups", () => {
  it("protects occupied and vacant assignments without inferring unknown floors", () => {
    const occupied = { floorNumber: 3, status: "occupied" };
    const vacant = { floorNumber: 5, status: "vacant" };
    const legacy = { floorNumber: null, unitNumber: "Etage 8" };
    expect(highestAssignedFloor([legacy])).toBe(0);
    expect(highestAssignedFloor([legacy, occupied])).toBe(3);
    expect(highestAssignedFloor([occupied, vacant])).toBe(5);
  });

  it("uses selected levels for distinct names, counts and currency totals", () => {
    const { residentialGroups, commercialGroups } = defaultMixedUseGroups();
    expect(residentialGroups[0]?.floors).toEqual([1]);
    expect(commercialGroups[0]?.floors).toEqual([0]);
    const groups = toCreatePropertyUnitGroups(
      [{ ...residentialGroups[0]!, floors: [0, 1], unitCount: "2", monthlyRentAmount: "300", currencyCode: "USD" }],
      [{ ...commercialGroups[0]!, floors: [0, 2], monthlyRentAmount: "700000", currencyCode: "CDF" }]
    );
    const units = expandMixedUseUnitGroups(groups);
    expect(units.map(unit => unit.floorNumber)).toEqual([0, 0, 1, 1, 0, 2]);
    expect(new Set(units.map(unit => unit.unitNumber)).size).toBe(6);
    expect(sumPotentialRentByCurrency(units)).toEqual([
      { currencyCode: "CDF", amount: 1400000 }, { currencyCode: "USD", amount: 1200 }
    ]);
  });

  it("builds distinct residential and commercial unit numbers from floor labels", () => {
    expect(buildMixedUseUnitNumber("Etage 1", "residential", 1)).toBe("Etage 1 - Logement 01");
    expect(buildMixedUseUnitNumber("RDC", "retail", 2)).toBe("RDC - Commerce 02");
  });

  it("expands groups with per-floor sequences and strips retail residential fields", () => {
    const units = expandMixedUseUnitGroups([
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
        currencyCode: "USD",
        sizeSqm: 120,
        floorLabel: "RDC",
        bedroomCount: 3,
        bathroomCount: 2,
        amenities: ["Parking"],
        features: ["Balcon"]
      }
    ]);

    expect(units).toEqual([
      expect.objectContaining({
        unitNumber: "Etage 1 - Logement 01",
        useClass: "residential",
        bedroomCount: 2
      }),
      expect.objectContaining({
        unitNumber: "Etage 1 - Logement 02",
        useClass: "residential"
      }),
      expect.objectContaining({
        unitNumber: "RDC - Commerce 01",
        useClass: "retail",
        bedroomCount: null,
        bathroomCount: null
      })
    ]);
  });

  it("totals potential rent separately by currency", () => {
    expect(
      sumPotentialRentByCurrency([
        { monthlyRentAmount: 450, currencyCode: "USD" },
        { monthlyRentAmount: 1500, currencyCode: "usd" },
        { monthlyRentAmount: 800000, currencyCode: "CDF" }
      ])
    ).toEqual([
      { currencyCode: "CDF", amount: 800000 },
      { currencyCode: "USD", amount: 1950 }
    ]);
  });

  it("requires both categories and commercial-safe payloads", () => {
    const groups = defaultMixedUseGroups();
    expect(validateMixedUseGroups(groups.residentialGroups, [])).toBe(
      "Ajoutez au moins un groupe de commerces."
    );

    const residential = {
      ...groups.residentialGroups[0]!,
      monthlyRentAmount: "450",
      depositAmount: "450",
      sizeSqm: "68",
      bedroomCount: "2",
      bathroomCount: "1",
      amenities: ["Parking"]
    };
    const commercial = {
      ...groups.commercialGroups[0]!,
      monthlyRentAmount: "1500",
      depositAmount: "0",
      sizeSqm: "120",
      bedroomCount: "4",
      amenities: ["Parking"]
    };

    expect(validateMixedUseGroups([residential], [commercial])).toBeNull();
    expect(toCreatePropertyUnitGroups([residential], [commercial])[1]).toEqual(
      expect.objectContaining({
        useClass: "retail",
        bedroomCount: null,
        bathroomCount: null,
        amenities: [],
        features: []
      })
    );
  });
});
