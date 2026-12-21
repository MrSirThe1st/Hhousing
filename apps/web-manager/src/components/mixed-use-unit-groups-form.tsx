"use client";

import WizardIcon from "./property-wizard-icon";
import { useEffect, useRef, useState } from "react";
import { AMENITY_OPTIONS, FEATURE_OPTIONS } from "./property-form-options";
import {
  floorName,
  validateGroup,
  countMixedUseUnits,
  createEmptyMixedUseGroup,
  type MixedUseUnitGroupFormState,
  type MixedUseUnitUseClass
} from "../lib/mixed-use-unit-groups";

export function FloorPicker({ upper, floors, count, onChange }: {
  upper: number;
  floors: number[];
  count: string;
  onChange: (values: number[]) => void;
}) {
  const total = Number(count) * floors.length;
  return (
    <fieldset className="min-w-0 space-y-2 sm:col-span-2">
      <legend className="text-sm font-medium text-gray-700">Appliquer à un ou plusieurs niveaux</legend>
      <div className="flex max-h-40 flex-wrap gap-2 overflow-auto py-1">
        {Array.from({ length: upper + 1 }, (_, floor) => (
          <label key={floor} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm has-checked:border-[#0063fe] has-checked:bg-blue-50 has-checked:text-[#0063fe]">
            <input type="checkbox" className="accent-[#0063fe]" checked={floors.includes(floor)}
              onChange={event => onChange(event.target.checked
                ? [...floors, floor].sort((a, b) => a - b)
                : floors.filter(value => value !== floor))} />
            {floorName(floor)}
          </label>
        ))}
      </div>
      <p className="text-sm text-slate-600">{!floors.length ? "Sélectionnez au moins un niveau." :
        Number.isInteger(Number(count)) && total > 0 ? `${count} par niveau × ${floors.length} = ${total} unité${total > 1 ? "s" : ""}` : "Indiquez le nombre d’unités par niveau."}</p>
    </fieldset>
  );
}

interface MixedUseUnitGroupsFormProps {
  upper: number;
  residentialGroups: MixedUseUnitGroupFormState[];
  commercialGroups: MixedUseUnitGroupFormState[];
  onChangeResidential: (groups: MixedUseUnitGroupFormState[]) => void;
  onChangeCommercial: (groups: MixedUseUnitGroupFormState[]) => void;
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

type Group = MixedUseUnitGroupFormState;

function defaultName(group: Group, index: number) {
  return `${group.useClass === "residential" ? "Logements" : "Locaux commerciaux"} · Groupe ${index + 1}`;
}

function GroupDrawer({ upper, initial, index, adding, onSave, onCancel }: {
  upper: number;
  initial: Group;
  index: number;
  adding: boolean;
  onSave: (group: Group) => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [group, setGroup] = useState(initial);
  const [showAmenities, setShowAmenities] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isResidential = group.useClass === "residential";

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previous;
    };
  }, []);

  function onChange(patch: Partial<Group>) {
    setError(null);
    setGroup(previous => ({ ...previous, ...patch }));
  }

  function onToggleList(field: "amenities" | "features", value: string) {
    const items = group[field];
    onChange({ [field]: items.includes(value) ? items.filter(item => item !== value) : [...items, value] });
  }

  function save() {
    const message = validateGroup(group, isResidential ? "Logements" : "Locaux commerciaux", index);
    if (message) {
      setError(message);
      return;
    }
    onSave({ ...group, groupName: group.groupName?.trim() });
  }

  return (
    <dialog ref={dialog} aria-labelledby="group-title" onCancel={onCancel}
      className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-none bg-white p-0 text-[#010a19] shadow-xl backdrop:bg-[#010a19]/40 sm:max-w-xl">
      <div className="flex h-full flex-col">
        <header className="border-b border-slate-200 px-5 py-4">
          <p className="text-sm font-medium text-[#0063fe]">{isResidential ? "Logements" : "Locaux commerciaux"}</p>
          <h2 id="group-title" className="text-xl font-semibold">{adding ? "Ajouter un groupe" : "Modifier le groupe"}</h2>
        </header>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-5">
          <label className="block text-sm font-medium text-gray-700">
            Nom du groupe <span className="font-normal text-slate-500">(facultatif)</span>
            <input value={group.groupName ?? ""} placeholder={defaultName(group, index)}
              onChange={event => onChange({ groupName: event.target.value })}
              className="mt-1.5 w-full rounded-lg border border-gray-300 px-3 py-2.5" />
          </label>
          <CurrencyButtons
            currencyCode={group.currencyCode}
            onChange={(currencyCode) => onChange({ currencyCode })}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-gray-700">Unités par niveau</span>
              <input
                type="number"
                min="1"
                step="1"
                value={group.unitCount}
                onChange={(event) => onChange({ unitCount: event.target.value })}
                className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
              />
            </label>
            <FloorPicker upper={upper} floors={group.floors} count={group.unitCount} onChange={floors => onChange({ floors, floorsEdited: true })} />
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
              <span className="mb-1.5 block text-sm font-medium text-gray-700">Dépôt de garantie</span>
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
                onClick={() => setShowAmenities(value => !value)}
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
        <footer className="border-t border-slate-200 p-4">
          {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
          <div className="flex justify-end gap-3 text-sm font-medium">
            <button type="button" onClick={onCancel} className="rounded-lg border border-gray-300 px-4 py-2.5 hover:bg-slate-50">Annuler</button>
            <button type="button" onClick={save} className="rounded-lg bg-[#0063fe] px-4 py-2.5 text-white hover:bg-[#0050d0]">Enregistrer</button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}

function MixedUseCategorySection({
  upper,
  useClass,
  title,
  description,
  groups,
  onChange
}: {
  upper: number;
  useClass: MixedUseUnitUseClass;
  title: string;
  description: string;
  groups: MixedUseUnitGroupFormState[];
  onChange: (groups: MixedUseUnitGroupFormState[]) => void;
}): React.ReactElement {
  const [editing, setEditing] = useState<Group | null>(null);
  const index = groups.findIndex(group => group.id === editing?.id);

  function duplicate(group: Group) {
    const { id } = createEmptyMixedUseGroup(useClass);
    onChange([...groups, { ...group, id, groupName: group.groupName ? `${group.groupName} (copie)` : undefined }]);
  }

  return (
    <section className="space-y-2">
      <div className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 ${useClass === "residential" ? "bg-blue-50" : "bg-slate-100"}`}>
        <h3 className="flex items-center gap-2 font-semibold text-[#010a19]">
          <WizardIcon name={useClass === "residential" ? "building-2" : "store"} />{title}
        </h3>
        <button type="button" className="py-1 text-sm font-medium text-[#0063fe] hover:underline"
          onClick={() => setEditing({ ...createEmptyMixedUseGroup(useClass), floors: [useClass === "retail" || !upper ? 0 : 1] })}>
          + Ajouter un groupe
        </button>
      </div>
      {!groups.length && <p className="text-sm text-slate-600">{description}</p>}
      {groups.map((group, position) => {
        const name = group.groupName || defaultName(group, position);
        const count = countMixedUseUnits([group], []);
        const incomplete = validateGroup(group, title, position);
        const extras = [...group.amenities, ...group.features];
        return (
          <article key={group.id} aria-label={name} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
            <details>
              <summary className="cursor-pointer text-slate-600 marker:text-[#0063fe]">
                <span className="font-semibold text-[#010a19] [overflow-wrap:anywhere]">{name}</span>
                {incomplete && <span className="ml-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">À compléter</span>}
                <span className="mt-1 flex flex-wrap justify-between gap-x-3">
                  <span>{count ? `${count} unité${count > 1 ? "s" : ""}` : "Quantité à préciser"}</span>
                  <span className="font-medium text-[#010a19]">{group.monthlyRentAmount
                    ? `${Number(group.monthlyRentAmount).toLocaleString("fr-FR")} ${group.currencyCode} / mois par unité` : "Loyer à préciser"}</span>
                </span>
                <span className="mt-1 block truncate" title={group.floors.map(floorName).join(", ")}>
                  {group.floors.map(floorName).join(", ") || "Niveaux à préciser"}
                </span>
              </summary>
              <div className="mt-2 space-y-1 rounded-lg bg-slate-50 p-3 text-slate-600">
                <p>{group.unitCount} par niveau · {group.floors.map(floorName).join(", ") || "—"}</p>
                <p>Surface · {group.sizeSqm ? `${group.sizeSqm} m²` : "—"}</p>
                <p>Dépôt de garantie · {group.depositAmount ? `${group.depositAmount} ${group.currencyCode}` : "—"}</p>
                {useClass === "residential" && <p>Chambres · {group.bedroomCount || "—"} · Salles de bain · {group.bathroomCount || "—"}</p>}
                {extras.length > 0 && <p>{extras.join(", ")}</p>}
              </div>
            </details>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 font-medium">
              <button type="button" onClick={() => setEditing(group)} className="py-1 text-[#0063fe] hover:underline">Modifier</button>
              <button type="button" onClick={() => duplicate(group)} className="py-1 text-slate-600 hover:underline">Dupliquer</button>
              <button type="button" onClick={() => onChange(groups.filter(item => item.id !== group.id))}
                className="ml-auto py-1 text-red-700 hover:underline">Supprimer</button>
            </div>
          </article>
        );
      })}
      {editing && <GroupDrawer upper={upper} initial={editing} adding={index < 0}
        index={index < 0 ? groups.length : index} onCancel={() => setEditing(null)}
        onSave={saved => {
          onChange(index < 0 ? [...groups, saved] : groups.map(group => group.id === saved.id ? saved : group));
          setEditing(null);
        }} />}
    </section>
  );
}

export default function MixedUseUnitGroupsForm({
  upper,
  residentialGroups,
  commercialGroups,
  onChangeResidential,
  onChangeCommercial
}: MixedUseUnitGroupsFormProps): React.ReactElement {
  return (
    <div className="space-y-6">
      <MixedUseCategorySection
        upper={upper}
        useClass="residential"
        title="Logements"
        description="Ajoutez un groupe par configuration de logement."
        groups={residentialGroups}
        onChange={onChangeResidential}
      />
      <MixedUseCategorySection
        upper={upper}
        useClass="retail"
        title="Locaux commerciaux"
        description="Regroupez les locaux commerciaux par étage et par loyer."
        groups={commercialGroups}
        onChange={onChangeCommercial}
      />
    </div>
  );
}
