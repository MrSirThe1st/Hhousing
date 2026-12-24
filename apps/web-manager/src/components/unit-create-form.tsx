"use client";

import { SearchableSelect } from "@/components/searchable-select";
import { StandardSelect } from "@/components/standard-select";

import { requestFailed } from "@/components/request-feedback";
import { PendingButton } from "@/components/universal-loading-state";
import UiIcon from "@/components/ui-icon";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { CreateUnitOutput, PropertyWithUnitsView } from "@hhousing/api-contracts";
import { postWithAuth } from "../lib/api-client";
import { AMENITY_OPTIONS, FEATURE_OPTIONS, UNIT_USE_CLASS_OPTIONS } from "./property-form-options";
import type { UnitFormState } from "./property-management.types";
import CreateSuccessBanner from "./create-success-banner";
import posthog from "posthog-js";

const INITIAL_UNIT_FORM: UnitFormState = {
  propertyId: "",
  useClass: "residential",
  unitNumber: "",
  monthlyRentAmount: "",
  depositAmount: "",
  currencyCode: "CDF",
  bedroomCount: "",
  bathroomCount: "",
  sizeSqm: "",
  unitCount: "1",
  amenities: [],
  features: []
};

function parseOptionalNumber(value: string): number | null | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function buildUnitNumber(baseUnitNumber: string, index: number, unitCount: number): string {
  if (unitCount === 1) {
    return baseUnitNumber;
  }

  return `${baseUnitNumber} - Unite ${index + 1}`;
}

type UnitFieldIconName =
  | "property"
  | "unit"
  | "rent"
  | "deposit"
  | "currency"
  | "bed"
  | "bath"
  | "size"
  | "count";

function UnitFieldIcon({ name }: { name: UnitFieldIconName }): React.ReactElement {
  switch (name) {
    case "property":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 text-slate-500" aria-hidden="true">
          <path d="M4 20.5V9.5L12 4l8 5.5v11" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M9 20.5v-5h6v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "unit":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 text-slate-500" aria-hidden="true">
          <path d="M5 18.5V5.5h14v13" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M8 9.5h8M8 13h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "rent":
    case "deposit":
    case "currency":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 text-slate-500" aria-hidden="true">
          <rect x="4" y="6" width="16" height="12" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M4 10h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M8 14.5h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "bed":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 text-slate-500" aria-hidden="true">
          <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M5.5 19c0-3.2 2.9-5.5 6.5-5.5s6.5 2.3 6.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "bath":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 text-slate-500" aria-hidden="true">
          <path d="M14.5 6.5a3 3 0 0 1 3.9 3.9l-7.8 7.8-4.6 1 1-4.6 7.5-7.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M13 8l3 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "size":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 text-slate-500" aria-hidden="true">
          <path d="M4 18.5h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M6.5 15l4-4 3 2.5 4.5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M15.5 8.5H18v2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "count":
      return (
        <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 text-slate-500" aria-hidden="true">
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="13.5" y="3.5" width="7" height="5" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="13.5" y="11.5" width="7" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
  }
}

function UnitFieldLabel({ icon, label }: { icon: UnitFieldIconName; label: string }): React.ReactElement {
  return (
    <span className="mb-1.5 flex items-center gap-1.5">
      <UnitFieldIcon name={icon} />
      <span>{label}</span>
    </span>
  );
}

interface UnitCreateFormProps {
  organizationId: string;
  currentScopeLabel: string;
  items: PropertyWithUnitsView[];
}

export default function UnitCreateForm({
  organizationId,
  currentScopeLabel,
  items
}: UnitCreateFormProps): React.ReactElement {
  const router = useRouter();
  const unitCreateOptions = useMemo(
    () => items.filter(({ property, units }) => property.propertyType === "multi_unit" || units.length === 0),
    [items]
  );
  const [unitForm, setUnitForm] = useState<UnitFormState>({
    ...INITIAL_UNIT_FORM,
    propertyId: unitCreateOptions[0]?.property.id ?? ""
  });
  const [unitBusy, setUnitBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [createdPropertyId, setCreatedPropertyId] = useState<string | null>(null);
  const [createdUnitId, setCreatedUnitId] = useState<string | null>(null);
  const [lastCreatedCount, setLastCreatedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const selectedCreateProperty = useMemo(
    () => unitCreateOptions.find(({ property }) => property.id === unitForm.propertyId) ?? null,
    [unitCreateOptions, unitForm.propertyId]
  );

  function toggleListValue(field: "amenities" | "features", value: string): void {
    setUnitForm((previous) => {
      const items = previous[field];
      return {
        ...previous,
        [field]: items.includes(value)
          ? items.filter((item) => item !== value)
          : [...items, value]
      };
    });
  }

  async function handleCreateUnit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setUnitBusy(true);
    setMessage(null);
    setError(null);
    setCreatedPropertyId(null);
    setCreatedUnitId(null);
    setLastCreatedCount(0);

    const unitNumberBase = unitForm.unitNumber.trim();
    if (unitNumberBase.length === 0) {
      setError("Le numéro ou préfixe d'unité est requis.");
      setUnitBusy(false);
      return;
    }

    const monthlyRentAmount = Number(unitForm.monthlyRentAmount);
    if (!Number.isFinite(monthlyRentAmount) || monthlyRentAmount <= 0) {
      setError("Le loyer mensuel doit être un nombre positif.");
      setUnitBusy(false);
      return;
    }

    const depositAmount = Number(unitForm.depositAmount);
    if (!Number.isFinite(depositAmount) || depositAmount < 0) {
      setError("La garantie locative doit être un nombre supérieur ou égal à zéro.");
      setUnitBusy(false);
      return;
    }

    const bedroomCount = parseOptionalNumber(unitForm.bedroomCount);
    if (bedroomCount === undefined) {
      setError("Le nombre de chambres doit être un nombre valide.");
      setUnitBusy(false);
      return;
    }

    const bathroomCount = parseOptionalNumber(unitForm.bathroomCount);
    if (bathroomCount === undefined) {
      setError("Le nombre de salles de bain doit être un nombre valide.");
      setUnitBusy(false);
      return;
    }

    const sizeSqm = parseOptionalNumber(unitForm.sizeSqm);
    if (sizeSqm === undefined) {
      setError("La superficie doit être un nombre valide.");
      setUnitBusy(false);
      return;
    }

    const unitCount = selectedCreateProperty?.property.propertyType === "single_unit"
      ? 1
      : Number(unitForm.unitCount);
    if (!Number.isInteger(unitCount) || unitCount < 1) {
      setError("Le nombre d'unités doit être un entier positif.");
      setUnitBusy(false);
      return;
    }

    if (unitForm.propertyId.trim().length === 0) {
      setError("Veuillez sélectionner un bien.");
      setUnitBusy(false);
      return;
    }

    let createdCount = 0;

    for (let index = 0; index < unitCount; index += 1) {
      const payload = {
        organizationId,
        propertyId: unitForm.propertyId,
        useClass: unitForm.useClass,
        unitNumber: buildUnitNumber(unitNumberBase, index, unitCount),
        monthlyRentAmount,
        depositAmount,
        currencyCode: unitForm.currencyCode.trim().toUpperCase(),
        bedroomCount,
        bathroomCount,
        sizeSqm,
        amenities: unitForm.amenities,
        features: unitForm.features
      };

      const result = await postWithAuth<CreateUnitOutput>("/api/units", payload).catch(requestFailed);

      if (!result.success) {
        setError(
          createdCount > 0
            ? `${createdCount} unité(s) créée(s) avant l'erreur: ${result.error}`
            : result.error
        );
        setUnitBusy(false);
        return;
      }

      createdCount += 1;
      setCreatedUnitId(result.data.unit.id);
    }

    posthog.capture("unit_created", {
      property_type: selectedCreateProperty?.property.propertyType ?? "unknown",
      unit_count: createdCount
    });

    const propertyId = unitForm.propertyId;
    setUnitForm({
      ...INITIAL_UNIT_FORM,
      propertyId
    });
    setCreatedPropertyId(propertyId);
    setLastCreatedCount(createdCount);
    setMessage(unitCount === 1 ? "Logement créé avec succès." : `${unitCount} logements créés avec succès.`);
    setUnitBusy(false);
    router.refresh();
  }

  return (
    <div className="workspace-page workspace-form">
      <div className="mb-6">
        <Link href="/dashboard/properties" className="hh-btn hh-btn-ghost hh-btn-back mb-4">
          <UiIcon name="arrow-left" /> Retour à mes biens
        </Link>
        <h1 className="text-2xl font-semibold text-[#010a19]">Ajouter un ou plusieurs logements</h1>
        <p className="mt-1 text-sm text-gray-500">Les unités seront ajoutées dans {currentScopeLabel.toLowerCase()}.</p>
      </div>

      <form onSubmit={handleCreateUnit} className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#010a19]">Configuration des unités</h2>
          <p className="mt-1 text-sm text-gray-500">
            Utilisez ce formulaire pour compléter un bien existant. Les photos restent gérées au niveau du bien.
          </p>
        </div>

        <label className="block text-sm font-medium text-gray-700">
          <UnitFieldLabel icon="property" label="Bien" />
          <SearchableSelect
            label="Bien"
            value={unitForm.propertyId}
            required
            className="w-full"
            placeholder={"Sélectionner un bien"}
            onChange={(choice) => {
              const selectedId = choice;
              const selectedOption = unitCreateOptions.find(({ property }) => property.id === selectedId);

              setUnitForm((previous) => ({
                ...previous,
                propertyId: selectedId,
                unitCount: selectedOption?.property.propertyType === "single_unit" ? "1" : previous.unitCount
              }));
            }}
            options={[
              { value: "", label: "Sélectionner un bien" },
              ...unitCreateOptions.map(({ property }) => ({ value: property.id, label: property.name }))
            ]}
          />
        </label>

        <label className="block text-sm font-medium text-gray-700">
          <span className="mb-1.5 block">Usage du logement</span>
          <StandardSelect
            value={unitForm.useClass}
            onChange={(event) =>
              setUnitForm((previous) => ({
                ...previous,
                useClass: event.target.value === "retail" ? "retail" : "residential"
              }))
            }
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal"
          >
            {UNIT_USE_CLASS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </StandardSelect>
        </label>

        {unitCreateOptions.length === 0 ? (
          <p className="text-sm text-gray-500">
            Aucun bien éligible. Les biens de type simple ne peuvent pas recevoir d'unité supplémentaire.
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          <label className="block text-sm font-medium text-gray-700 xl:col-span-2">
            <UnitFieldLabel icon="unit" label="Numéro ou préfixe d'unité" />
            <input
              value={unitForm.unitNumber}
              onChange={(event) => setUnitForm((previous) => ({ ...previous, unitNumber: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal"
              placeholder="Numéro ou préfixe d'unité"
              required
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            <UnitFieldLabel icon="rent" label="Loyer mensuel" />
            <input
              value={unitForm.monthlyRentAmount}
              onChange={(event) => setUnitForm((previous) => ({ ...previous, monthlyRentAmount: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal"
              placeholder="Loyer mensuel"
              inputMode="decimal"
              required
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            <UnitFieldLabel icon="deposit" label="Garantie locative" />
            <input
              value={unitForm.depositAmount}
              onChange={(event) => setUnitForm((previous) => ({ ...previous, depositAmount: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal"
              placeholder="Garantie locative"
              inputMode="decimal"
              required
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            <UnitFieldLabel icon="currency" label="Devise" />
            <StandardSelect
              value={unitForm.currencyCode}
              onChange={(event) => setUnitForm((previous) => ({ ...previous, currencyCode: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal bg-white"
              required
            >
              <option value="CDF">CDF (Franc Congolais)</option>
              <option value="USD">USD (Dollar Américain)</option>
            </StandardSelect>
          </label>
          <label className="block text-sm font-medium text-gray-700">
            <UnitFieldLabel icon="bed" label="Chambres" />
            <input
              value={unitForm.bedroomCount}
              onChange={(event) => setUnitForm((previous) => ({ ...previous, bedroomCount: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal"
              placeholder="Chambres"
              inputMode="numeric"
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            <UnitFieldLabel icon="bath" label="Salles de bain" />
            <input
              value={unitForm.bathroomCount}
              onChange={(event) => setUnitForm((previous) => ({ ...previous, bathroomCount: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal"
              placeholder="Salles de bain"
              inputMode="decimal"
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            <UnitFieldLabel icon="size" label="Surface m²" />
            <input
              value={unitForm.sizeSqm}
              onChange={(event) => setUnitForm((previous) => ({ ...previous, sizeSqm: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal"
              placeholder="Surface m²"
              inputMode="decimal"
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            <UnitFieldLabel icon="count" label="Nombre d'unités" />
            <input
              value={unitForm.unitCount}
              onChange={(event) => setUnitForm((previous) => ({ ...previous, unitCount: event.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal"
              placeholder="Nombre d'unités"
              inputMode="numeric"
              disabled={selectedCreateProperty?.property.propertyType === "single_unit"}
              required
            />
          </label>
        </div>

        <p className="text-sm text-gray-500">
          {selectedCreateProperty?.property.propertyType === "single_unit"
            ? "Ce bien est de type simple: une seule unité peut être créée."
            : "Si vous créez plusieurs unités, le champ numéro sert de préfixe et des suffixes seront ajoutés automatiquement."}
        </p>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-[#010a19]">Équipements de base</h3>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {AMENITY_OPTIONS.map((amenity) => (
                <label key={amenity} className="flex items-center gap-2 text-sm text-gray-600">
                  <input
                    type="checkbox"
                    checked={unitForm.amenities.includes(amenity)}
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
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {FEATURE_OPTIONS.map((feature) => (
                <label key={feature} className="flex items-center gap-2 text-sm text-gray-600">
                  <input
                    type="checkbox"
                    checked={unitForm.features.includes(feature)}
                    onChange={() => toggleListValue("features", feature)}
                    className="h-4 w-4 rounded border-gray-300"
                  />
                  <span>{feature}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {message ? (
          <CreateSuccessBanner
            message={message}
            links={[
              ...(createdUnitId && lastCreatedCount === 1
                ? [{ href: `/dashboard/units/${createdUnitId}`, label: "Voir l'unité" }]
                : []),
              ...(createdPropertyId
                ? [{ href: `/dashboard/properties/${createdPropertyId}`, label: "Voir le bien" }]
                : []),
              { href: "/dashboard/properties", label: "Retour à la liste" }
            ]}
          />
        ) : null}
        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <div className="hh-form-actions">
          <PendingButton pending={unitBusy}
            type="submit"
            disabled={unitBusy || unitCreateOptions.length === 0}
            className="hh-btn hh-btn-primary"
          >
            <UiIcon name="plus" /> {selectedCreateProperty?.property.propertyType === "multi_unit" && Number(unitForm.unitCount || "1") > 1
              ? "Créer les unités"
              : "Créer l'unité"}
          </PendingButton>
        </div>
      </form>

    </div>
  );
}