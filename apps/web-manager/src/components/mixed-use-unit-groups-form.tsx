"use client";

import { useState } from "react";
import { AMENITY_OPTIONS, FEATURE_OPTIONS } from "./property-form-options";
import {
  createEmptyMixedUseGroup,
  type MixedUseUnitGroupFormState,
  type MixedUseUnitUseClass
} from "../lib/mixed-use-unit-groups";

interface MixedUseUnitGroupsFormProps {
  residentialGroups: MixedUseUnitGroupFormState[];
  commercialGroups: MixedUseUnitGroupFormState[];
  onChangeResidential: (groups: MixedUseUnitGroupFormState[]) => void;
  onChangeCommercial: (groups: MixedUseUnitGroupFormState[]) => void;
}

function updateGroup(
  groups: MixedUseUnitGroupFormState[],
  groupId: string,
  patch: Partial<MixedUseUnitGroupFormState>
): MixedUseUnitGroupFormState[] {
  return groups.map((group) => (group.id === groupId ? { ...group, ...patch } : group));
}

function toggleGroupListValue(
  groups: MixedUseUnitGroupFormState[],
  groupId: string,
  field: "amenities" | "features",
  value: string
): MixedUseUnitGroupFormState[] {
  return groups.map((group) => {
    if (group.id !== groupId) {
      return group;
    }

    const items = group[field];
    return {
      ...group,
      [field]: items.includes(value) ? items.filter((item) => item !== value) : [...items, value]
    };
  });
}

function CurrencyButtons({
  currencyCode,
  onChange
}: {
  currencyCode: string;
  onChange: (currencyCode: string) => void;
}): React.ReactElement {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {(["CDF", "USD"] as const).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => onChange(code)}
          className={`rounded-lg border px-3 py-3 text-left text-sm transition ${
            currencyCode === code
              ? "border-[#0063fe] bg-[#0063fe]/5 ring-2 ring-[#0063fe]/20"
              : "border-gray-200 hover:border-gray-300"
          }`}
        >
          <span className="font-semibold text-[#010a19]">{code}</span>
          <span className="mt-0.5 block text-slate-500">
            {code === "CDF" ? "Franc congolais" : "Dollar américain"}
          </span>
        </button>
      ))}
    </div>
  );
}

function MixedUseGroupCard({
  group,
  index,
  canRemove,
  showAmenities,
  onToggleAmenities,
  onChange,
  onToggleList,
  onRemove
}: {
  group: MixedUseUnitGroupFormState;
  index: number;
  canRemove: boolean;
  showAmenities: boolean;
  onToggleAmenities: () => void;
  onChange: (patch: Partial<MixedUseUnitGroupFormState>) => void;
  onToggleList: (field: "amenities" | "features", value: string) => void;
  onRemove: () => void;
}): React.ReactElement {
  const isResidential = group.useClass === "residential";
  const title = isResidential ? `Groupe de logements ${index + 1}` : `Groupe de commerces ${index + 1}`;

  return (
    <div className="space-y-4 rounded-lg border border-gray-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#010a19]">{title}</h3>
          <p className="mt-1 text-sm text-slate-500">
            {isResidential
              ? "Loyer, surface, étage et caractéristiques résidentielles de ce groupe."
              : "Loyer, surface et étage de ce groupe commercial, sans champs résidentiels."}
          </p>
        </div>
        {canRemove ? (
          <button
            type="button"
            onClick={onRemove}
            className="text-sm font-medium text-slate-500 hover:text-red-600"
          >
            Retirer
          </button>
        ) : null}
      </div>

      <CurrencyButtons
        currencyCode={group.currencyCode}
        onChange={(currencyCode) => onChange({ currencyCode })}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-gray-700">Nombre d&apos;unités</span>
          <input
            type="number"
            min="1"
            step="1"
            value={group.unitCount}
            onChange={(event) => onChange({ unitCount: event.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-gray-700">Étage</span>
          <input
            value={group.floorLabel}
            onChange={(event) => onChange({ floorLabel: event.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
            placeholder={isResidential ? "Ex. Etage 1" : "Ex. RDC"}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-gray-700">Loyer mensuel</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={group.monthlyRentAmount}
            onChange={(event) => onChange({ monthlyRentAmount: event.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
            placeholder="Montant"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-gray-700">Caution</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={group.depositAmount}
            onChange={(event) => onChange({ depositAmount: event.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
            placeholder="Montant"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-gray-700">Surface m²</span>
          <input
            type="number"
            min="0"
            step="0.1"
            value={group.sizeSqm}
            onChange={(event) => onChange({ sizeSqm: event.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
            placeholder="Ex. 85"
          />
        </label>
        {isResidential ? (
          <>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-gray-700">Chambres (optionnel)</span>
              <input
                type="number"
                min="0"
                step="1"
                value={group.bedroomCount}
                onChange={(event) => onChange({ bedroomCount: event.target.value })}
                className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
                placeholder="Ex. 2"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-gray-700">Salles de bain (optionnel)</span>
              <input
                type="number"
                min="0"
                step="0.5"
                value={group.bathroomCount}
                onChange={(event) => onChange({ bathroomCount: event.target.value })}
                className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
                placeholder="Ex. 1"
              />
            </label>
          </>
        ) : null}
      </div>

      {isResidential ? (
        <div>
          <button
            type="button"
            onClick={onToggleAmenities}
            className="text-sm font-medium text-[#0063fe] hover:underline"
          >
            {showAmenities ? "Masquer les équipements" : "Ajouter des équipements (optionnel)"}
          </button>
          {showAmenities ? (
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-gray-200 p-4">
                <h4 className="text-sm font-semibold text-[#010a19]">Équipements de base</h4>
                <div className="mt-3 grid grid-cols-1 gap-2">
                  {AMENITY_OPTIONS.map((amenity) => (
                    <label key={amenity} className="flex items-center gap-2 text-sm text-gray-600">
                      <input
                        type="checkbox"
                        checked={group.amenities.includes(amenity)}
                        onChange={() => onToggleList("amenities", amenity)}
                        className="h-4 w-4 rounded border-gray-300"
                      />
                      <span>{amenity}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="rounded-lg border border-gray-200 p-4">
                <h4 className="text-sm font-semibold text-[#010a19]">Atouts et finitions</h4>
                <div className="mt-3 grid grid-cols-1 gap-2">
                  {FEATURE_OPTIONS.map((feature) => (
                    <label key={feature} className="flex items-center gap-2 text-sm text-gray-600">
                      <input
                        type="checkbox"
                        checked={group.features.includes(feature)}
                        onChange={() => onToggleList("features", feature)}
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
      ) : null}
    </div>
  );
}

function MixedUseCategorySection({
  useClass,
  title,
  description,
  groups,
  onChange
}: {
  useClass: MixedUseUnitUseClass;
  title: string;
  description: string;
  groups: MixedUseUnitGroupFormState[];
  onChange: (groups: MixedUseUnitGroupFormState[]) => void;
}): React.ReactElement {
  const [openAmenityGroupIds, setOpenAmenityGroupIds] = useState<string[]>([]);

  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-base font-semibold text-[#010a19]">{title}</h3>
        <p className="mt-1 text-sm text-slate-600">{description}</p>
      </div>
      {groups.map((group, index) => (
        <MixedUseGroupCard
          key={group.id}
          group={group}
          index={index}
          canRemove={groups.length > 1}
          showAmenities={openAmenityGroupIds.includes(group.id)}
          onToggleAmenities={() =>
            setOpenAmenityGroupIds((previous) =>
              previous.includes(group.id)
                ? previous.filter((id) => id !== group.id)
                : [...previous, group.id]
            )
          }
          onChange={(patch) => onChange(updateGroup(groups, group.id, patch))}
          onToggleList={(field, value) => onChange(toggleGroupListValue(groups, group.id, field, value))}
          onRemove={() => onChange(groups.filter((item) => item.id !== group.id))}
        />
      ))}
      <button
        type="button"
        onClick={() => onChange([...groups, createEmptyMixedUseGroup(useClass, groups.length + 1)])}
        className="text-sm font-medium text-[#0063fe] hover:underline"
      >
        Ajouter un groupe
      </button>
    </section>
  );
}

export default function MixedUseUnitGroupsForm({
  residentialGroups,
  commercialGroups,
  onChangeResidential,
  onChangeCommercial
}: MixedUseUnitGroupsFormProps): React.ReactElement {
  return (
    <div className="space-y-6">
      <MixedUseCategorySection
        useClass="residential"
        title="Logements"
        description="Ajoutez un groupe par configuration de logement."
        groups={residentialGroups}
        onChange={onChangeResidential}
      />
      <MixedUseCategorySection
        useClass="retail"
        title="Commerces"
        description="Les commerces n'utilisent pas les champs résidentiels."
        groups={commercialGroups}
        onChange={onChangeCommercial}
      />
    </div>
  );
}
