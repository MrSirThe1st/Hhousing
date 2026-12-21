"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { CreatePropertyOutput } from "@hhousing/api-contracts";
import type { Owner } from "@hhousing/domain";
import { postWithAuth } from "../lib/api-client";
import { AMENITY_OPTIONS, FEATURE_OPTIONS, propertyUseClassLabel } from "./property-form-options";
import type { PropertyFormState } from "./property-management.types";
import MixedUseUnitGroupsForm, { FloorPicker } from "./mixed-use-unit-groups-form";
import UniversalLoadingState from "./universal-loading-state";
import CreateSuccessBanner from "./create-success-banner";
import CitySelect from "./city-select";
import {
  floorName,
  countMixedUseUnits,
  defaultMixedUseGroups,
  expandMixedUseUnitGroups,
  sumPotentialRentByCurrency,
  toCreatePropertyUnitGroups,
  validateMixedUseGroups
} from "../lib/mixed-use-unit-groups";
import WizardIcon from "./property-wizard-icon";
import posthog from "posthog-js";

type WizardStep = "type" | "where" | "owner" | "rent" | "confirm";

const ALL_WIZARD_STEPS: Array<{ id: WizardStep; label: string }> = [
  { id: "type", label: "Type de bien" },
  { id: "where", label: "Localisation" },
  { id: "owner", label: "Propriétaire" },
  { id: "rent", label: "Configuration" },
  { id: "confirm", label: "Récapitulatif" }
];

const INITIAL_PROPERTY_FORM: PropertyFormState = {
  name: "",
  address: "",
  city: "",
  countryCode: "CD",
  clientId: "",
  propertyType: "single_unit",
  useClass: "residential",
  yearBuilt: "",
  monthlyRentAmount: "",
  depositAmount: "",
  currencyCode: "CDF",
  bedroomCount: "",
  bathroomCount: "",
  sizeSqm: "",
  unitCount: "1",
  amenities: [],
  features: [],
  ...defaultMixedUseGroups()
};

interface PropertyCreateFormProps {
  organizationId: string;
  owners: Owner[];
  /** When false (particulier), owner step is hidden if a single org owner exists. */
  managedPropertyMode?: boolean;
  /** When true, return to /onboarding after create. */
  fromOnboarding?: boolean;
}

const propertyTypes = [
  { id: "single", icon: "house", title: "Bien individuel", description: "Une maison, un appartement ou un local à louer." },
  { id: "residential", icon: "building-2", title: "Immeuble résidentiel", description: "Plusieurs logements avec un loyer commun." },
  { id: "mixed_use", icon: "store", title: "Immeuble mixte", description: "Des logements et des locaux commerciaux avec des loyers distincts." }
] as const;

function PropertyFieldLabel({ icon, label }: { icon: React.ComponentProps<typeof WizardIcon>["name"]; label: string }): React.ReactElement {
  return (
    <span className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700">
      <WizardIcon name={icon} className="size-4 text-slate-500" />
      <span>{label}</span>
    </span>
  );
}

function formatMoney(amount: string, currencyCode: string): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) {
    return "—";
  }
  return `${value.toLocaleString("fr-FR")} ${currencyCode}`;
}

export default function PropertyCreateForm({
  organizationId,
  owners: initialOwners,
  managedPropertyMode = true,
  fromOnboarding = false
}: PropertyCreateFormProps): React.ReactElement {
  const router = useRouter();
  const showOwnerStep = managedPropertyMode || initialOwners.length > 1;
  const wizardSteps = useMemo(
    () => (showOwnerStep ? ALL_WIZARD_STEPS : ALL_WIZARD_STEPS.filter((step) => step.id !== "owner")),
    [showOwnerStep]
  );

  const [step, setStep] = useState<WizardStep>("type");
  const [propertyForm, setPropertyForm] = useState<PropertyFormState>({
    ...INITIAL_PROPERTY_FORM,
    clientId: initialOwners[0]?.id ?? ""
  });
  const [propertyBusy, setPropertyBusy] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const [showAmenities, setShowAmenities] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [createdPropertyId, setCreatedPropertyId] = useState<string | null>(null);

  const isMultiUnit = propertyForm.propertyType === "multi_unit";
  const isMixedUseBuilding = isMultiUnit && propertyForm.useClass === "mixed_use";
  const [upperText, setUpperText] = useState("");
  const [floors, setFloors] = useState([0]);
  const upper = Number(upperText);
  const structureValid = !!upperText && Number.isInteger(upper) && upper >= 0 && upper <= 999;
  const structureLabel = structureValid ? (upper ? `R+${upper} · ${upper + 1} niveaux` : "RDC · 1 niveau") : "À préciser";
  const residentialCount = Number(propertyForm.unitCount) * floors.length;
  const mixedCount = countMixedUseUnits(propertyForm.residentialGroups, propertyForm.commercialGroups);
  const mixedUsePreviewUnits = isMixedUseBuilding && mixedCount <= 200 &&
    [...propertyForm.residentialGroups, ...propertyForm.commercialGroups].every(group =>
      group.floors.length && Number.isInteger(Number(group.unitCount)) && Number(group.unitCount) > 0)
    ? expandMixedUseUnitGroups(
        toCreatePropertyUnitGroups(propertyForm.residentialGroups, propertyForm.commercialGroups)
      )
    : [];
  const mixedUseIncomeTotals = sumPotentialRentByCurrency(mixedUsePreviewUnits);
  const stepIndex = wizardSteps.findIndex((item) => item.id === step);
  const selectedOwner = initialOwners.find((owner) => owner.id === propertyForm.clientId) ?? null;

  function toggleListValue(field: "amenities" | "features", value: string): void {
    setPropertyForm((previous) => {
      const items = previous[field];
      return {
        ...previous,
        [field]: items.includes(value)
          ? items.filter((item) => item !== value)
          : [...items, value]
      };
    });
  }

  function parseOptionalNumber(value: string): number | null | undefined {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return null;
    }

    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  function validateStep(currentStep: WizardStep): string | null {
    if (currentStep === "where") {
      if (isMultiUnit && !structureValid) return "Indiquez un nombre entier d’étages entre 0 et 999.";
      if (!propertyForm.name.trim()) {
        return "Indiquez le nom du bien.";
      }
      if (!propertyForm.address.trim()) {
        return "Indiquez l'adresse du bien.";
      }
      if (!propertyForm.city.trim()) {
        return "Sélectionnez la ville.";
      }
      if (!propertyForm.countryCode.trim()) {
        return "Sélectionnez le pays.";
      }
      const yearBuilt = parseOptionalNumber(propertyForm.yearBuilt);
      if (yearBuilt === undefined) {
        return "L'année de construction doit être un nombre valide.";
      }
      return null;
    }

    if (currentStep === "owner") {
      if (!propertyForm.clientId) {
        return "Sélectionnez le propriétaire du bien.";
      }
      return null;
    }

    if (currentStep === "rent") {
      if (isMultiUnit && !isMixedUseBuilding && !floors.length) return "Sélectionnez au moins un niveau.";
      if (isMultiUnit && !isMixedUseBuilding && residentialCount > 200) return "Le total des unités ne peut pas dépasser 200.";
      if (isMixedUseBuilding) {
        return validateMixedUseGroups(propertyForm.residentialGroups, propertyForm.commercialGroups);
      }

      const monthlyRentAmount = Number(propertyForm.monthlyRentAmount);
      if (!Number.isFinite(monthlyRentAmount) || monthlyRentAmount <= 0) {
        return "Le loyer mensuel doit être un nombre positif.";
      }
      const depositAmount = Number(propertyForm.depositAmount);
      if (!Number.isFinite(depositAmount) || depositAmount < 0) {
        return "Le dépôt de garantie doit être un nombre supérieur ou égal à zéro.";
      }
      if (!propertyForm.currencyCode.trim()) {
        return "Choisissez la devise du loyer.";
      }
      const bedroomCount = parseOptionalNumber(propertyForm.bedroomCount);
      if (bedroomCount === undefined) {
        return "Le nombre de chambres doit être un nombre valide.";
      }
      const bathroomCount = parseOptionalNumber(propertyForm.bathroomCount);
      if (bathroomCount === undefined) {
        return "Le nombre de salles de bain doit être un nombre valide.";
      }
      const sizeSqm = parseOptionalNumber(propertyForm.sizeSqm);
      if (sizeSqm === undefined) {
        return "La superficie doit être un nombre valide.";
      }
      const unitCount = isMultiUnit ? Number(propertyForm.unitCount) : 1;
      if (!Number.isInteger(unitCount) || unitCount < 1) {
        return "Le nombre d'unités doit être un entier positif.";
      }
      return null;
    }

    return null;
  }

  function goNext(): void {
    setError(null);
    const validationError = validateStep(step);
    if (validationError) {
      setError(validationError);
      return;
    }
    const next = wizardSteps[stepIndex + 1];
    if (next) {
      setStep(next.id);
    }
  }

  function goBack(): void {
    setError(null);
    const previous = wizardSteps[stepIndex - 1];
    if (previous) {
      setStep(previous.id);
    }
  }

  async function uploadPhotos(): Promise<string[]> {
    if (photos.length === 0) {
      return [];
    }

    const { buildPublicMediaObjectPath } = await import("../lib/storage/public-media");
    const { uploadPublicMediaBrowser } = await import("../lib/storage/upload-public-media-browser");

    return Promise.all(
      photos.map(async (file, index) => {
        const filePath = buildPublicMediaObjectPath(
          organizationId,
          "property-photos",
          `${index}-${file.name}`
        );
        return uploadPublicMediaBrowser(filePath, file);
      })
    );
  }

  async function handleConfirm(): Promise<void> {
    setPropertyBusy(true);
    setError(null);
    setMessage(null);
    setCreatedPropertyId(null);

    for (const wizardStep of wizardSteps) {
      if (wizardStep.id === "type" || wizardStep.id === "confirm") {
        continue;
      }
      const validationError = validateStep(wizardStep.id);
      if (validationError) {
        setError(validationError);
        setStep(wizardStep.id);
        setPropertyBusy(false);
        return;
      }
    }

    if (!propertyForm.clientId) {
      setError("Sélectionnez le propriétaire du bien.");
      setStep(showOwnerStep ? "owner" : "where");
      setPropertyBusy(false);
      return;
    }

    const monthlyRentAmount = Number(propertyForm.monthlyRentAmount);
    const depositAmount = Number(propertyForm.depositAmount);
    const yearBuilt = parseOptionalNumber(propertyForm.yearBuilt);
    const bedroomCount = parseOptionalNumber(propertyForm.bedroomCount);
    const bathroomCount = parseOptionalNumber(propertyForm.bathroomCount);
    const sizeSqm = parseOptionalNumber(propertyForm.sizeSqm);
    const unitCount = isMixedUseBuilding
      ? countMixedUseUnits(propertyForm.residentialGroups, propertyForm.commercialGroups)
      : isMultiUnit
        ? Number(propertyForm.unitCount)
        : 1;

    let photoUrls: string[] = [];

    try {
      photoUrls = await uploadPhotos();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Erreur de téléchargement des photos.");
      setPropertyBusy(false);
      return;
    }

    const payload = {
      organizationId,
      name: propertyForm.name.trim(),
      address: propertyForm.address.trim(),
      city: propertyForm.city.trim(),
      countryCode: propertyForm.countryCode.trim().toUpperCase(),
      ownerId: propertyForm.clientId,
      propertyType: propertyForm.propertyType,
      useClass: propertyForm.useClass,
      yearBuilt,
      ...(isMultiUnit ? { upperFloorCount: upper } : {}),
      photoUrls,
      ...(isMixedUseBuilding
        ? {
            unitTemplates: toCreatePropertyUnitGroups(
              propertyForm.residentialGroups,
              propertyForm.commercialGroups
            )
          }
        : {
            unitTemplate: {
              monthlyRentAmount,
              depositAmount,
              currencyCode: propertyForm.currencyCode.trim().toUpperCase(),
              bedroomCount,
              bathroomCount,
              sizeSqm,
              amenities: propertyForm.amenities,
              features: propertyForm.features,
              ...(isMultiUnit ? { floors } : {}),
              unitCount
            }
          })
    };

    const result = await postWithAuth<CreatePropertyOutput>("/api/properties", payload);

    if (!result.success) {
      setError(result.error);
      setPropertyBusy(false);
      return;
    }

    posthog.capture("property_created", {
      property_type: propertyForm.propertyType,
      unit_count: isMultiUnit && !isMixedUseBuilding ? residentialCount : unitCount,
      created_from_onboarding: fromOnboarding
    });

    if (fromOnboarding) {
      router.push("/onboarding");
      router.refresh();
      return;
    }

    setPropertyForm({
      ...INITIAL_PROPERTY_FORM,
      ...defaultMixedUseGroups(),
      clientId: initialOwners[0]?.id ?? ""
    });
    setUpperText("");
    setFloors([0]);
    setPhotos([]);
    setShowAmenities(false);
    setStep("type");
    setCreatedPropertyId(result.data.property.id);
    setMessage("Bien créé avec succès.");
    setPropertyBusy(false);
    router.refresh();
  }

  const selectedType = propertyTypes[!isMultiUnit ? 0 : isMixedUseBuilding ? 2 : 1];
  const typeLabel = selectedType.title;
  const { residentialGroups, commercialGroups, unitCount, monthlyRentAmount, currencyCode } = propertyForm;
  const validCount = (value: string) => Number.isInteger(Number(value)) && Number(value) > 0;
  const groups = isMixedUseBuilding ? [...residentialGroups, ...commercialGroups] : [propertyForm];
  const countsReady = !isMultiUnit || structureValid && (isMixedUseBuilding ? mixedUsePreviewUnits.length > 0 : floors.length > 0 && validCount(unitCount) && residentialCount <= 200);
  const incomeReady = countsReady && groups.every(group =>
    validCount(group.unitCount) && Number.isFinite(Number(group.monthlyRentAmount)) && Number(group.monthlyRentAmount) > 0
  );
  const income = isMixedUseBuilding ? mixedUseIncomeTotals : [
    { amount: Number(monthlyRentAmount) * (isMultiUnit ? residentialCount : 1), currencyCode }
  ];
  const distribution = new Map<number, number>();
  if (isMultiUnit && countsReady) {
    if (isMixedUseBuilding) {
      for (const unit of mixedUsePreviewUnits) {
        if (unit.floorNumber != null) distribution.set(unit.floorNumber, (distribution.get(unit.floorNumber) ?? 0) + 1);
      }
    } else {
      floors.forEach(floor => distribution.set(floor, Number(unitCount)));
    }
  }
  const floorSummary = isMultiUnit && (
    <div className="space-y-2 text-sm">
      <p className="font-medium text-slate-900">{structureLabel}</p>
      {countsReady && (
        <div className="max-h-40 space-y-1 overflow-auto">
          {[...distribution].sort(([a], [b]) => a - b).map(([floor, count]) => (
            <p key={floor} className="flex justify-between gap-2"><span>{floorName(floor)}</span><span>{count} unité{count > 1 ? "s" : ""}</span></p>
          ))}
          <p className="font-semibold">Total · {isMixedUseBuilding ? mixedCount : residentialCount} unité{(isMixedUseBuilding ? mixedCount : residentialCount) > 1 ? "s" : ""}</p>
        </div>
      )}
    </div>
  );
  const location = [propertyForm.address.trim(), propertyForm.city, propertyForm.countryCode === "CD" ? "RDC" : propertyForm.countryCode].filter(Boolean).join(", ");
  const currencyLabel = propertyForm.currencyCode === "USD" ? "USD (Dollar)" : "CDF (Franc congolais)";
  const mixedUseAmenityCount = propertyForm.residentialGroups.reduce(
    (sum, group) => sum + group.amenities.length,
    0
  );
  const mixedUseFeatureCount = propertyForm.residentialGroups.reduce(
    (sum, group) => sum + group.features.length,
    0
  );
  const extrasSummary = [
    propertyForm.amenities.length > 0 ? `${propertyForm.amenities.length} équipement${propertyForm.amenities.length > 1 ? "s" : ""}` : null,
    propertyForm.features.length > 0 ? `${propertyForm.features.length} atout${propertyForm.features.length > 1 ? "s" : ""}` : null,
    photos.length > 0 ? `${photos.length} photo${photos.length > 1 ? "s" : ""}` : null
  ].filter(Boolean).join(" · ") || "Aucun (peut attendre)";
  const mixedUseExtrasSummary = [
    mixedUseAmenityCount > 0 ? `${mixedUseAmenityCount} équipement${mixedUseAmenityCount > 1 ? "s" : ""}` : null,
    mixedUseFeatureCount > 0 ? `${mixedUseFeatureCount} atout${mixedUseFeatureCount > 1 ? "s" : ""}` : null,
    photos.length > 0 ? `${photos.length} photo${photos.length > 1 ? "s" : ""}` : null
  ].filter(Boolean).join(" · ") || "Aucun (peut attendre)";

  return (
    <div className="@container mx-auto max-w-[1280px] p-4 sm:p-8">
      <div className="mb-6">
        <Link
          href={fromOnboarding ? "/onboarding" : "/dashboard/properties"}
          className="mb-4 inline-block text-sm text-[#0063fe] hover:underline"
        >
          {fromOnboarding ? "← Retour à la configuration" : "← Retour à mes biens"}
        </Link>
        <h1 className="text-2xl font-semibold text-[#010a19]">
          {fromOnboarding ? "Premier bien" : "Ajouter un bien"}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Renseignez les informations du bien et ses conditions de location.
        </p>
        {message ? (
          <CreateSuccessBanner
            className="mt-4"
            message={message}
            links={[
              ...(createdPropertyId
                ? [{ href: `/dashboard/properties/${createdPropertyId}`, label: "Voir la fiche" }]
                : []),
              { href: "/dashboard/properties", label: "Retour à la liste" }
            ]}
          />
        ) : null}
      </div>

      <div className="grid items-start gap-6 @min-[880px]:grid-cols-[minmax(0,2.2fr)_minmax(280px,1fr)]">
      <div className="min-w-0 space-y-5">
        <ol aria-label="Étapes" className="flex">
          {wizardSteps.map(({ id, label }, index) => (
            <li key={id} aria-current={step === id ? "step" : undefined}
              className="relative flex flex-1 flex-col items-center gap-2">
              {index > 0 && <span className={`absolute right-1/2 top-4 h-0.5 w-full ${index <= stepIndex ? "bg-[#0063fe]" : "bg-slate-200"}`} />}
              <span className={`relative z-10 grid size-8 place-items-center rounded-full text-sm font-semibold ring-4 ring-slate-50 ${step === id
                ? "bg-[#0063fe] text-white" : index < stepIndex ? "bg-blue-100 text-[#0063fe]" : "border bg-white text-slate-500 border-slate-200"}`}>
                {index < stepIndex ? <WizardIcon name="check" /> : index + 1}
              </span>
              <span className={`sr-only text-xs @min-[520px]:not-sr-only ${step === id ? "font-semibold text-[#0063fe]" : "text-slate-600"}`}>{label}</span>
            </li>
          ))}
        </ol>
        <p className="text-center text-sm font-medium @min-[520px]:hidden">
          Étape {stepIndex + 1} sur {wizardSteps.length} · {wizardSteps[stepIndex]?.label}
        </p>
        {step === "type" ? (
          <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="pb-2 text-lg font-semibold text-[#010a19]">Quel type de bien souhaitez-vous ajouter ?</h2>
            {propertyTypes.map(({ id, icon, title, description }) => {
              const selected = selectedType.id === id;
              return (
                <button key={id} type="button" aria-pressed={selected}
                  onClick={() => setPropertyForm(previous => ({
                    ...previous,
                    propertyType: id === "single" ? "single_unit" : "multi_unit",
                    useClass: id === "mixed_use" ? "mixed_use" : "residential",
                    unitCount: id === "single" ? "1" : previous.unitCount === "1" ? "2" : previous.unitCount,
                    ...(id === "mixed_use" && (!previous.residentialGroups.length || !previous.commercialGroups.length)
                      ? defaultMixedUseGroups() : {})
                  }))}
                  className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left transition ${selected
                    ? "border-[#0063fe] bg-[#0063fe]/5 ring-1 ring-[#0063fe]" : "border-gray-200 hover:border-blue-300 hover:bg-slate-50"}`}>
                  <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${selected ? "bg-[#0063fe] text-white" : "bg-slate-100 text-slate-600"}`}>
                    <WizardIcon name={icon} className="size-5" />
                  </span>
                  <span className="flex-1">
                    <span className="font-semibold text-[#010a19]">{title}</span>
                    <span className="mt-1 block text-sm text-slate-600">{description}</span>
                  </span>
                  <span className={`grid size-5 shrink-0 place-items-center rounded-full border ${selected ? "border-[#0063fe] bg-[#0063fe] text-white" : "border-slate-300"}`}>
                    {selected && <WizardIcon name="check" />}
                  </span>
                </button>
              );
            })}
          </section>
        ) : null}

        {step === "where" ? (
          <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-[#010a19]">Où est le bien ?</h2>
              <p className="mt-1 text-sm text-slate-600">Nom et adresse pour le retrouver facilement.</p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <PropertyFieldLabel icon="house" label="Nom du bien" />
                <input
                  value={propertyForm.name}
                  onChange={(event) => setPropertyForm((prev) => ({ ...prev, name: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
                  placeholder="Ex. Résidence Gombe, Villa Limete"
                  autoFocus
                />
              </label>
              <label className="block sm:col-span-2">
                <PropertyFieldLabel icon="map-pin" label="Adresse" />
                <input
                  value={propertyForm.address}
                  onChange={(event) => setPropertyForm((prev) => ({ ...prev, address: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
                  placeholder="Avenue, quartier, commune"
                />
              </label>
              <div className="block">
                <PropertyFieldLabel icon="landmark" label="Ville" />
                <CitySelect
                  value={propertyForm.city}
                  onChange={(value) => setPropertyForm((prev) => ({ ...prev, city: value }))}
                />
              </div>
              <label className="block">
                <PropertyFieldLabel icon="globe" label="Pays" />
                <select
                  value={propertyForm.countryCode}
                  onChange={(event) => setPropertyForm((prev) => ({ ...prev, countryCode: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm bg-white outline-none focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
                >
                  <option value="CD">RD Congo</option>
                </select>
              </label>
              <label className="block sm:col-span-2">
                <PropertyFieldLabel icon="calendar" label="Année de construction (facultative)" />
                <input
                  type="number"
                  min="1800"
                  max="2200"
                  value={propertyForm.yearBuilt}
                  onChange={(event) => setPropertyForm((prev) => ({ ...prev, yearBuilt: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
                  placeholder="Ex. 2018"
                />
              </label>
            </div>
            {isMultiUnit && (
              <div className="space-y-3 border-t border-slate-200 pt-5">
                <h3 className="font-semibold">Structure de l’immeuble</h3>
                <label className="block text-sm font-medium text-gray-700">
                  Nombre d’étages au-dessus du rez-de-chaussée
                  <input type="number" min="0" max="999" step="1" placeholder="0 pour le RDC seul" value={upperText}
                    className="mt-2 block w-full max-w-xs rounded-lg border border-gray-300 px-3 py-2.5"
                    onChange={event => {
                      const value = event.target.value;
                      setUpperText(value);
                      const limit = Number(value);
                      if (!value || !Number.isInteger(limit) || limit < 0 || limit > 999) return;
                      setFloors(previous => previous.filter(floor => floor <= limit));
                      setPropertyForm(previous => ({
                        ...previous,
                        residentialGroups: previous.residentialGroups.map(group => ({
                          ...group, floors: group.floorsEdited ? group.floors.filter(floor => floor <= limit) : [Math.min(limit, 1)]
                        })),
                        commercialGroups: previous.commercialGroups.map(group => ({
                          ...group, floors: group.floors.filter(floor => floor <= limit)
                        }))
                      }));
                    }} />
                </label>
                <p aria-live="polite" className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-[#0063fe]">{structureLabel}</p>
              </div>
            )}
          </section>
        ) : null}

        {step === "owner" ? (
          <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-[#010a19]">Qui est le propriétaire ?</h2>
              <p className="mt-1 text-sm text-slate-600">
                Le bien sera rattaché à ce propriétaire dans vos biens.
              </p>
            </div>
            <label className="block">
              <PropertyFieldLabel icon="user-round" label="Propriétaire" />
              <select
                value={propertyForm.clientId}
                onChange={(event) => setPropertyForm((prev) => ({ ...prev, clientId: event.target.value }))}
                className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
              >
                <option value="">Sélectionner un propriétaire</option>
                {initialOwners.map((owner) => (
                  <option key={owner.id} value={owner.id}>
                    {owner.name}
                    {owner.ownerType === "organization" ? " · votre organisation" : " · client"}
                  </option>
                ))}
              </select>
            </label>
            {initialOwners.length === 0 ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                Aucun propriétaire disponible. Créez d&apos;abord un propriétaire dans Clients.
              </p>
            ) : null}
          </section>
        ) : null}

        {step === "rent" ? (
          <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-[#010a19]">
                {isMixedUseBuilding ? "Configurez les logements et commerces" : "Conditions de location"}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {isMixedUseBuilding
                  ? "Regroupez les unités qui partagent les mêmes caractéristiques et le même loyer."
                  : isMultiUnit
                    ? "Ces conditions s’appliquent à tous les logements."
                    : "Indiquez le loyer mensuel et les caractéristiques du bien."}
              </p>
            </div>

            {isMixedUseBuilding ? (
              <MixedUseUnitGroupsForm upper={upper}
                residentialGroups={propertyForm.residentialGroups}
                commercialGroups={propertyForm.commercialGroups}
                onChangeResidential={(residentialGroups) =>
                  setPropertyForm((previous) => ({ ...previous, residentialGroups }))
                }
                onChangeCommercial={(commercialGroups) =>
                  setPropertyForm((previous) => ({ ...previous, commercialGroups }))
                }
              />
            ) : (
              <>

            <div className="rounded-lg border border-dashed border-gray-300 px-4 py-3">
              <p className="text-sm font-medium text-[#010a19]">En quelle devise percevez-vous le loyer ?</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPropertyForm((prev) => ({ ...prev, currencyCode: "CDF" }))}
                  className={`rounded-lg border px-3 py-3 text-left text-sm transition ${
                    propertyForm.currencyCode === "CDF"
                      ? "border-[#0063fe] bg-[#0063fe]/5 ring-2 ring-[#0063fe]/20"
                      : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <span className="font-semibold text-[#010a19]">CDF</span>
                  <span className="mt-0.5 block text-slate-500">Franc congolais</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPropertyForm((prev) => ({ ...prev, currencyCode: "USD" }))}
                  className={`rounded-lg border px-3 py-3 text-left text-sm transition ${
                    propertyForm.currencyCode === "USD"
                      ? "border-[#0063fe] bg-[#0063fe]/5 ring-2 ring-[#0063fe]/20"
                      : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <span className="font-semibold text-[#010a19]">USD</span>
                  <span className="mt-0.5 block text-slate-500">Dollar américain</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <PropertyFieldLabel icon="banknote" label="Loyer mensuel" />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={propertyForm.monthlyRentAmount}
                  onChange={(event) => setPropertyForm((prev) => ({ ...prev, monthlyRentAmount: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
                  placeholder="Montant"
                  autoFocus
                />
              </label>
              <label className="block">
                <PropertyFieldLabel icon="shield-check" label="Dépôt de garantie" />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={propertyForm.depositAmount}
                  onChange={(event) => setPropertyForm((prev) => ({ ...prev, depositAmount: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
                  placeholder="Montant"
                />
              </label>
              <label className="block">
                <PropertyFieldLabel icon="bed" label="Chambres (facultatives)" />
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={propertyForm.bedroomCount}
                  onChange={(event) => setPropertyForm((prev) => ({ ...prev, bedroomCount: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
                  placeholder="Ex. 2"
                />
              </label>
              <label className="block">
                <PropertyFieldLabel icon="bath" label="Salles de bain (facultatives)" />
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={propertyForm.bathroomCount}
                  onChange={(event) => setPropertyForm((prev) => ({ ...prev, bathroomCount: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
                  placeholder="Ex. 1"
                />
              </label>
              <label className="block">
                <PropertyFieldLabel icon="ruler" label="Surface en m² (facultative)" />
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={propertyForm.sizeSqm}
                  onChange={(event) => setPropertyForm((prev) => ({ ...prev, sizeSqm: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
                  placeholder="Ex. 85"
                />
              </label>
              {isMultiUnit ? (
                <label className="block">
                  <PropertyFieldLabel icon="door-open" label="Unités par niveau" />
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={propertyForm.unitCount}
                    onChange={(event) => setPropertyForm((prev) => ({ ...prev, unitCount: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
                    placeholder="Ex. 8"
                  />
                </label>
              ) : null}
            </div>
            {isMultiUnit && <FloorPicker upper={upper} floors={floors} count={unitCount} onChange={setFloors} />}

            <div>
              <button
                type="button"
                onClick={() => setShowAmenities((previous) => !previous)}
                className="text-sm font-medium text-[#0063fe] hover:underline"
              >
                {showAmenities ? "Masquer les équipements" : "Ajouter des équipements (facultatif)"}
              </button>
              {showAmenities ? (
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-gray-200 p-4">
                    <h3 className="text-sm font-semibold text-[#010a19]">Équipements de base</h3>
                    <div className="mt-3 grid grid-cols-1 gap-2">
                      {AMENITY_OPTIONS.map((amenity) => (
                        <label key={amenity} className="flex items-center gap-2 text-sm text-gray-600">
                          <input
                            type="checkbox"
                            checked={propertyForm.amenities.includes(amenity)}
                            onChange={() => toggleListValue("amenities", amenity)}
                            className="h-4 w-4 rounded border-gray-300"
                          />
                          <span>{amenity}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-lg border border-gray-200 p-4">
                    <h3 className="text-sm font-semibold text-[#010a19]">Atouts et finitions</h3>
                    <div className="mt-3 grid grid-cols-1 gap-2">
                      {FEATURE_OPTIONS.map((feature) => (
                        <label key={feature} className="flex items-center gap-2 text-sm text-gray-600">
                          <input
                            type="checkbox"
                            checked={propertyForm.features.includes(feature)}
                            onChange={() => toggleListValue("features", feature)}
                            className="h-4 w-4 rounded border-gray-300"
                          />
                          <span>{feature}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
              </>
            )}
          </section>
        ) : null}

        {step === "confirm" ? (
          <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-[#010a19]">Récapitulatif</h2>
              <p className="mt-1 text-sm text-slate-600">Vérifiez le résumé avant de créer le bien.</p>
            </div>
            <div>
              {floorSummary}
              {isMultiUnit && !isMixedUseBuilding && income.map(total => (
                <p key={total.currencyCode} className="mt-2 text-sm font-semibold text-[#0063fe]">Revenu mensuel potentiel · {formatMoney(String(total.amount), total.currencyCode)}</p>
              ))}
            </div>

            <dl className="space-y-3 rounded-lg border border-gray-100 bg-slate-50 px-4 py-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Type</dt>
                <dd className="text-right font-medium text-[#010a19]">{typeLabel}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Usage</dt>
                <dd className="text-right font-medium text-[#010a19]">{propertyUseClassLabel(propertyForm.useClass)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Bien</dt>
                <dd className="text-right font-medium text-[#010a19]">{propertyForm.name.trim() || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Adresse</dt>
                <dd className="text-right font-medium text-[#010a19]">
                  {[propertyForm.address.trim(), propertyForm.city.trim()].filter(Boolean).join(", ") || "—"}
                </dd>
              </div>
              {showOwnerStep ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Propriétaire</dt>
                  <dd className="text-right font-medium text-[#010a19]">{selectedOwner?.name ?? "—"}</dd>
                </div>
              ) : null}
              {isMixedUseBuilding ? (
                <>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Logements</dt>
                    <dd className="text-right font-medium text-[#010a19]">
                      {mixedUsePreviewUnits.filter((unit) => unit.useClass === "residential").length}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Commerces</dt>
                    <dd className="text-right font-medium text-[#010a19]">
                      {mixedUsePreviewUnits.filter((unit) => unit.useClass === "retail").length}
                    </dd>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Loyer</dt>
                    <dd className="text-right font-medium text-[#010a19]">
                      {formatMoney(propertyForm.monthlyRentAmount, propertyForm.currencyCode)} / mois
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Dépôt de garantie</dt>
                    <dd className="text-right font-medium text-[#010a19]">
                      {formatMoney(propertyForm.depositAmount, propertyForm.currencyCode)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Devise</dt>
                    <dd className="text-right font-medium text-[#010a19]">{currencyLabel}</dd>
                  </div>
                  {isMultiUnit ? (
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500">Logements</dt>
                      <dd className="text-right font-medium text-[#010a19]">{residentialCount}</dd>
                    </div>
                  ) : null}
                </>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Extras</dt>
                <dd className="text-right font-medium text-[#010a19]">
                  {isMixedUseBuilding ? mixedUseExtrasSummary : extrasSummary}
                </dd>
              </div>
            </dl>

            {isMixedUseBuilding ? (
              <div className="space-y-4">
                {(
                  [
                    {
                      title: "Logements",
                      units: mixedUsePreviewUnits.filter((unit) => unit.useClass === "residential")
                    },
                    {
                      title: "Commerces",
                      units: mixedUsePreviewUnits.filter((unit) => unit.useClass === "retail")
                    }
                  ] as const
                ).map((section) => (
                  <div key={section.title} className="rounded-lg border border-gray-100 bg-slate-50 px-4 py-3">
                    <h3 className="text-sm font-semibold text-[#010a19]">{section.title}</h3>
                    <ul className="mt-3 space-y-2 text-sm">
                      {section.units.map((unit) => (
                        <li key={unit.unitNumber} className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                          <span className="font-medium text-[#010a19]">{unit.unitNumber} · {unit.floorLabel}</span>
                          <span className="text-slate-600">
                            {formatMoney(String(unit.monthlyRentAmount), unit.currencyCode)} / mois
                            {" · "}
                            {unit.sizeSqm.toLocaleString("fr-FR")} m²
                            {" · "}
                            dépôt de garantie {formatMoney(String(unit.depositAmount), unit.currencyCode)}
                            {unit.useClass === "residential" && unit.bedroomCount !== null
                              ? ` · ${unit.bedroomCount} ch.`
                              : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <div className="rounded-lg border border-gray-100 bg-slate-50 px-4 py-3 text-sm">
                  <h3 className="font-semibold text-[#010a19]">Revenu locatif potentiel</h3>
                  <ul className="mt-2 space-y-1">
                    {mixedUseIncomeTotals.map((total) => (
                      <li key={total.currencyCode} className="flex justify-between gap-4">
                        <span className="text-slate-500">{total.currencyCode}</span>
                        <span className="font-medium text-[#010a19]">
                          {total.amount.toLocaleString("fr-FR")} {total.currencyCode} / mois
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}

            <div className="space-y-3 rounded-lg border border-dashed border-gray-300 px-4 py-3">
              <p className="text-sm font-medium text-[#010a19]">Photos (optionnel — peut attendre)</p>
              <label className="block">
                <PropertyFieldLabel icon="image" label="Photos du bien" />
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(event) => setPhotos(Array.from(event.target.files ?? []))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </label>
              {photos.length > 0 ? (
                <p className="text-sm text-slate-500">
                  {photos.length} photo{photos.length > 1 ? "s" : ""} sélectionnée{photos.length > 1 ? "s" : ""}.
                  Elles seront partagées par {isMultiUnit ? "toutes les unités" : "l'unité"} de ce bien.
                </p>
              ) : (
                <p className="text-sm text-slate-500">Vous pourrez ajouter des photos plus tard depuis la fiche du bien.</p>
              )}
            </div>
          </section>
        ) : null}

        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          {stepIndex > 0 ? (
            <button
              type="button"
              onClick={goBack}
              disabled={propertyBusy}
              className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
            >
              <WizardIcon name="arrow-left" className="mr-1 inline size-4" /> Retour
            </button>
          ) : (
            <span />
          )}
          {step === "confirm" ? (
            <button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={propertyBusy}
              className="rounded-lg bg-[#0063fe] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0050d0] disabled:opacity-60"
            >
              Créer le bien
            </button>
          ) : (
            <button
              type="button"
              onClick={goNext}
              disabled={propertyBusy}
              className="rounded-lg bg-[#0063fe] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0050d0] disabled:opacity-60"
            >
              Continuer <WizardIcon name="arrow-right" className="ml-1 inline size-4" />
            </button>
          )}
        </div>
      </div>

      <aside className="space-y-5 rounded-xl border border-gray-200 bg-white p-5 text-sm shadow-sm [overflow-wrap:anywhere] @min-[880px]:sticky @min-[880px]:top-20">
        <h2 className="text-base font-semibold text-[#010a19]">Aperçu du bien</h2>
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <WizardIcon name={selectedType.icon} className="size-6 shrink-0 text-[#0063fe]" />
          <div>
            {propertyForm.name.trim() && <p className="text-lg font-semibold">{propertyForm.name}</p>}
            <p className="font-medium text-[#0063fe]">{typeLabel}</p>
          </div>
        </div>
        <dl className="space-y-4 text-slate-500 [&_dd]:mt-1 [&_dd]:font-medium [&_dd]:text-slate-900">
          <div><dt>Localisation</dt><dd>{propertyForm.city || propertyForm.address.trim() ? location : "À préciser"}</dd></div>
          <div><dt>Propriétaire</dt><dd>{selectedOwner?.name || "À préciser"}</dd></div>
          {isMultiUnit && (
            <div className="flex flex-wrap gap-5">
              <div><dt>Logements</dt><dd>{isMixedUseBuilding
                ? countsReady ? countMixedUseUnits(residentialGroups, []) : "—"
                : countsReady ? residentialCount : "—"}</dd></div>
              {isMixedUseBuilding && <div><dt>Locaux commerciaux</dt><dd>{countsReady ? countMixedUseUnits([], commercialGroups) : "—"}</dd></div>}
            </div>
          )}
        </dl>
        {floorSummary}
        <div className="rounded-lg bg-[#0063fe]/5 p-4">
          <p className="font-medium text-slate-700">Revenu locatif mensuel potentiel</p>
          {incomeReady ? income.map(total => (
            <p key={total.currencyCode} className="mt-1 text-xl font-semibold tabular-nums text-[#0063fe]">{formatMoney(String(total.amount), total.currencyCode)}</p>
          )) : <p className="mt-1 text-slate-500">À calculer après saisie des loyers</p>}
        </div>
      </aside>
      </div>
      {propertyBusy ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a19]/35 backdrop-blur-[1px]">
          <UniversalLoadingState minHeightClassName="min-h-0" className="h-full w-full" />
        </div>
      ) : null}
    </div>
  );
}
