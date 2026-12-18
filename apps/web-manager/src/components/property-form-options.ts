export const AMENITY_OPTIONS = [
  "Parking",
  "Eau courante",
  "Electricite",
  "Gardien",
  "Internet fibre",
  "Ascenseur"
] as const;

export const FEATURE_OPTIONS = [
  "Balcon",
  "Cuisine equipee",
  "Climatisation",
  "Jardin",
  "Piscine",
  "Groupe electrogene"
] as const;

export const PROPERTY_USE_CLASS_OPTIONS = [
  { value: "residential", label: "Résidentiel" },
  { value: "mixed_use", label: "Mixte (commerce en rez-de-chaussée)" }
] as const;

export const UNIT_USE_CLASS_OPTIONS = [
  { value: "residential", label: "Résidentiel" },
  { value: "retail", label: "Commerce (rez-de-chaussée)" }
] as const;

export type PropertyUseClass = (typeof PROPERTY_USE_CLASS_OPTIONS)[number]["value"];
export type UnitUseClass = (typeof UNIT_USE_CLASS_OPTIONS)[number]["value"];

function readUseClassField(record: object): unknown {
  if (!("useClass" in record)) {
    return undefined;
  }

  return (record as { useClass?: unknown }).useClass;
}

export function readPropertyUseClass(record: object): PropertyUseClass {
  return readUseClassField(record) === "mixed_use" ? "mixed_use" : "residential";
}

export function readUnitUseClass(record: object): UnitUseClass {
  return readUseClassField(record) === "retail" ? "retail" : "residential";
}

export function propertyUseClassLabel(value: PropertyUseClass): string {
  return PROPERTY_USE_CLASS_OPTIONS.find((option) => option.value === value)?.label ?? "Résidentiel";
}

export function unitUseClassLabel(value: UnitUseClass): string {
  return UNIT_USE_CLASS_OPTIONS.find((option) => option.value === value)?.label ?? "Résidentiel";
}