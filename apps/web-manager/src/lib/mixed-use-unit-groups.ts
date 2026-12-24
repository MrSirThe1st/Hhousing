import type { CreatePropertyUnitGroupInput } from "@hhousing/api-contracts";

export function highestAssignedFloor(units: ReadonlyArray<{ floorNumber?: number | null }>): number {
  return units.reduce((highest, unit) => Math.max(highest, unit.floorNumber ?? 0), 0);
}

export function floorName(floor: number | null | undefined): string {
  if (floor == null) return "Étage non renseigné";
  return floor === 0 ? "Rez-de-chaussée" : floor === 1 ? "1er étage" : `${floor}e étage`;
}

export type MixedUseUnitUseClass = "residential" | "retail";

export interface MixedUseUnitGroupFormState {
  id: string;
  groupName?: string;
  useClass: MixedUseUnitUseClass;
  unitCount: string;
  monthlyRentAmount: string;
  depositAmount: string;
  currencyCode: string;
  sizeSqm: string;
  floors: number[];
  floorsEdited?: boolean;
  bedroomCount: string;
  bathroomCount: string;
  amenities: string[];
  features: string[];
}

export interface MixedUseGeneratedUnitPreview {
  unitNumber: string;
  useClass: MixedUseUnitUseClass;
  monthlyRentAmount: number;
  depositAmount: number;
  currencyCode: string;
  sizeSqm: number;
  floorLabel: string;
  floorNumber?: number;
  bedroomCount: number | null;
  bathroomCount: number | null;
  amenities: string[];
  features: string[];
}

export interface MixedUseIncomeTotal {
  currencyCode: string;
  amount: number;
}

let mixedUseGroupSequence = 0;

export function createEmptyMixedUseGroup(
  useClass: MixedUseUnitUseClass,
  sequence = 1
): MixedUseUnitGroupFormState {
  mixedUseGroupSequence += 1;
  return {
    id: `${useClass}-${sequence}-${mixedUseGroupSequence}`,
    useClass,
    unitCount: "1",
    monthlyRentAmount: "",
    depositAmount: "",
    currencyCode: "CDF",
    sizeSqm: "",
    floors: [useClass === "retail" ? 0 : 1],
    bedroomCount: "",
    bathroomCount: "",
    amenities: [],
    features: []
  };
}

export function defaultMixedUseGroups(): {
  residentialGroups: MixedUseUnitGroupFormState[];
  commercialGroups: MixedUseUnitGroupFormState[];
} {
  return {
    residentialGroups: [createEmptyMixedUseGroup("residential", 1)],
    commercialGroups: [createEmptyMixedUseGroup("retail", 1)]
  };
}

export function buildMixedUseUnitNumber(
  floorLabel: string,
  useClass: MixedUseUnitUseClass,
  sequenceOnFloor: number
): string {
  const label = useClass === "retail" ? "Commerce" : "Logement";
  return `${floorLabel.trim()} - ${label} ${String(sequenceOnFloor).padStart(2, "0")}`;
}

function parseRequiredPositiveNumber(value: string): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parseRequiredNonNegativeNumber(value: string): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function parseOptionalNumber(value: string): number | null | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function validateGroup(group: MixedUseUnitGroupFormState, categoryLabel: string, index: number): string | null {
  const groupLabel = `${categoryLabel} ${index + 1}`;
  const unitCount = Number(group.unitCount);
  if (!Number.isInteger(unitCount) || unitCount < 1) {
    return `${groupLabel} : le nombre d'unités doit être un entier positif.`;
  }

  if (!group.floors.length || new Set(group.floors).size !== group.floors.length) {
    return `${groupLabel} : indiquez l'étage.`;
  }

  const monthlyRentAmount = parseRequiredPositiveNumber(group.monthlyRentAmount);
  if (monthlyRentAmount === null) {
    return `${groupLabel} : le loyer mensuel doit être un nombre positif.`;
  }

  const depositAmount = parseRequiredNonNegativeNumber(group.depositAmount);
  if (depositAmount === null) {
    return `${groupLabel} : la garantie locative doit être un nombre supérieur ou égal à zéro.`;
  }

  if (!group.currencyCode.trim()) {
    return `${groupLabel} : choisissez la devise du loyer.`;
  }

  const sizeSqm = parseRequiredPositiveNumber(group.sizeSqm);
  if (sizeSqm === null) {
    return `${groupLabel} : la surface doit être un nombre positif.`;
  }

  if (group.useClass === "residential") {
    const bedroomCount = parseOptionalNumber(group.bedroomCount);
    if (bedroomCount === undefined || (bedroomCount !== null && (!Number.isInteger(bedroomCount) || bedroomCount < 0))) {
      return `${groupLabel} : le nombre de chambres doit être un nombre valide.`;
    }
    const bathroomCount = parseOptionalNumber(group.bathroomCount);
    if (bathroomCount === undefined || (bathroomCount !== null && bathroomCount < 0)) {
      return `${groupLabel} : le nombre de salles de bain doit être un nombre valide.`;
    }
  }

  return null;
}

export function validateMixedUseGroups(
  residentialGroups: MixedUseUnitGroupFormState[],
  commercialGroups: MixedUseUnitGroupFormState[]
): string | null {
  if (residentialGroups.length === 0) {
    return "Ajoutez au moins un groupe de logements.";
  }
  if (commercialGroups.length === 0) {
    return "Ajoutez au moins un groupe de commerces.";
  }

  for (const [index, group] of residentialGroups.entries()) {
    const error = validateGroup(group, "Logements", index);
    if (error) {
      return error;
    }
  }

  for (const [index, group] of commercialGroups.entries()) {
    const error = validateGroup(group, "Commerces", index);
    if (error) {
      return error;
    }
  }

  const totalUnits = [...residentialGroups, ...commercialGroups].reduce(
    (sum, group) => sum + Number(group.unitCount) * group.floors.length,
    0
  );
  if (totalUnits > 200) {
    return "Le total des unités ne peut pas dépasser 200.";
  }

  return null;
}

export function toCreatePropertyUnitGroups(
  residentialGroups: MixedUseUnitGroupFormState[],
  commercialGroups: MixedUseUnitGroupFormState[]
): CreatePropertyUnitGroupInput[] {
  return [...residentialGroups, ...commercialGroups].flatMap((group) => group.floors.map((floorNumber) => {
    const bedroomCount = group.useClass === "residential" ? parseOptionalNumber(group.bedroomCount) : null;
    const bathroomCount = group.useClass === "residential" ? parseOptionalNumber(group.bathroomCount) : null;

    return {
      useClass: group.useClass,
      unitCount: Number(group.unitCount),
      monthlyRentAmount: Number(group.monthlyRentAmount),
      depositAmount: Number(group.depositAmount),
      currencyCode: group.currencyCode.trim().toUpperCase(),
      sizeSqm: Number(group.sizeSqm),
      floorNumber,
      bedroomCount: bedroomCount === undefined ? null : bedroomCount,
      bathroomCount: bathroomCount === undefined ? null : bathroomCount,
      amenities: group.useClass === "residential" ? group.amenities : [],
      features: group.useClass === "residential" ? group.features : []
    };
  }));
}

export function expandMixedUseUnitGroups(
  groups: CreatePropertyUnitGroupInput[]
): MixedUseGeneratedUnitPreview[] {
  const counters = new Map<string, number>();
  const units: MixedUseGeneratedUnitPreview[] = [];

  for (const group of groups) {
    const floorLabel = group.floorNumber == null ? group.floorLabel?.trim() ?? "" : floorName(group.floorNumber);
    const counterKey = group.floorNumber == null ? `${group.useClass}:${floorLabel.toLowerCase()}` : group.useClass;

    for (let index = 0; index < group.unitCount; index += 1) {
      const sequenceOnFloor = (counters.get(counterKey) ?? 0) + 1;
      counters.set(counterKey, sequenceOnFloor);
      units.push({
        unitNumber: group.floorNumber == null
          ? buildMixedUseUnitNumber(floorLabel, group.useClass, sequenceOnFloor)
          : `${group.useClass === "retail" ? "Commerce" : "Logement"} ${String(sequenceOnFloor).padStart(2, "0")}`,
        useClass: group.useClass,
        monthlyRentAmount: group.monthlyRentAmount,
        depositAmount: group.depositAmount,
        currencyCode: group.currencyCode.trim().toUpperCase(),
        sizeSqm: group.sizeSqm,
        floorLabel,
        floorNumber: group.floorNumber,
        bedroomCount: group.useClass === "retail" ? null : group.bedroomCount ?? null,
        bathroomCount: group.useClass === "retail" ? null : group.bathroomCount ?? null,
        amenities: group.useClass === "retail" ? [] : group.amenities ?? [],
        features: group.useClass === "retail" ? [] : group.features ?? []
      });
    }
  }

  return units;
}

export function sumPotentialRentByCurrency(
  units: Array<{ monthlyRentAmount: number; currencyCode: string }>
): MixedUseIncomeTotal[] {
  const totals = new Map<string, number>();

  for (const unit of units) {
    const currencyCode = unit.currencyCode.trim().toUpperCase();
    totals.set(currencyCode, (totals.get(currencyCode) ?? 0) + unit.monthlyRentAmount);
  }

  return [...totals.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([currencyCode, amount]) => ({ currencyCode, amount }));
}

export function countMixedUseUnits(
  residentialGroups: MixedUseUnitGroupFormState[],
  commercialGroups: MixedUseUnitGroupFormState[]
): number {
  return [...residentialGroups, ...commercialGroups].reduce(
    (sum, group) => sum + (Number.isInteger(Number(group.unitCount)) ? Number(group.unitCount) * group.floors.length : 0),
    0
  );
}
