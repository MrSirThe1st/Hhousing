"use client";

import EmptyState from "@/components/empty-state";
import StatusBadge from "@/components/status-badge";
import UiIcon from "@/components/ui-icon";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ResponsiveTable from "./responsive-table";
import type { PropertyWithUnitsView } from "@hhousing/api-contracts";
import type { PropertyManagementPanelProps } from "./property-management.types";

type PropertyStatusFilter = "all" | "active" | "archived";
type PropertyTypeFilter = "all" | "single_unit" | "multi_unit";
type UnitStatusFilter = "all" | "occupied" | "vacant" | "inactive";
type PropertyOwnerFilterOption = {
  id: string;
  label: string;
};

function formatPropertyTypeLabel(value: "single_unit" | "multi_unit"): string {
  return value === "single_unit" ? "Simple" : "Multi-logements";
}

function formatPropertyStatusLabel(value: string): string {
  return value === "active" ? "Actif" : "Archivé";
}

function formatUnitStatusLabel(value: string): string {
  if (value === "occupied") {
    return "Occupée";
  }

  if (value === "vacant") {
    return "Libre";
  }

  return "Inactive";
}

function formatCurrencyAmount(amount: number, currencyCode: string): string {
  return `${amount.toLocaleString("fr-FR")} ${currencyCode}`;
}

export default function PropertyManagementPanel({
  items,
}: PropertyManagementPanelProps): React.ReactElement {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"properties" | "units">("properties");
  const [propertySearchTerm, setPropertySearchTerm] = useState("");
  const [propertyStatusFilter, setPropertyStatusFilter] = useState<PropertyStatusFilter>("all");
  const [propertyTypeFilter, setPropertyTypeFilter] = useState<PropertyTypeFilter>("all");
  const [propertyOwnerFilter, setPropertyOwnerFilter] = useState<string>("all");
  const [unitSearchTerm, setUnitSearchTerm] = useState("");
  const [unitPropertyFilter, setUnitPropertyFilter] = useState<string>("all");
  const [unitStatusFilter, setUnitStatusFilter] = useState<UnitStatusFilter>("all");

  const propertyOptions: PropertyWithUnitsView[] = useMemo(() => items, [items]);
  const propertyOwnerOptions = useMemo<PropertyOwnerFilterOption[]>(() => {
    const optionsMap = new Map<string, PropertyOwnerFilterOption>();

    items.forEach(({ property }) => {
      if (!optionsMap.has(property.ownerId)) {
        optionsMap.set(property.ownerId, {
          id: property.ownerId,
          label: property.ownerName
        });
      }
    });

    return Array.from(optionsMap.values()).sort((left, right) => left.label.localeCompare(right.label, "fr"));
  }, [items]);
  const summary = useMemo(() => {
    const totalProperties = items.length;
    const totalUnits = items.reduce((count, entry) => count + entry.units.length, 0);
    const occupiedUnits = items.reduce(
      (count, entry) => count + entry.units.filter((unit) => unit.status === "occupied").length,
      0
    );
    const occupancyRate = totalUnits === 0 ? 0 : Math.round((occupiedUnits / totalUnits) * 100);

    return { totalProperties, totalUnits, occupancyRate };
  }, [items]);
  const filteredProperties = useMemo(() => {
    const normalizedSearchTerm = propertySearchTerm.trim().toLowerCase();

    return items.filter(({ property, units }) => {
      const matchesSearch =
        normalizedSearchTerm.length === 0 ||
        property.name.toLowerCase().includes(normalizedSearchTerm) ||
        property.address.toLowerCase().includes(normalizedSearchTerm) ||
        property.city.toLowerCase().includes(normalizedSearchTerm) ||
        property.ownerName.toLowerCase().includes(normalizedSearchTerm) ||
        (property.clientName?.toLowerCase().includes(normalizedSearchTerm) ?? false);
      const matchesStatus = propertyStatusFilter === "all" || property.status === propertyStatusFilter;
      const matchesType = propertyTypeFilter === "all" || property.propertyType === propertyTypeFilter;
      const matchesOwner = propertyOwnerFilter === "all" || property.ownerId === propertyOwnerFilter;

      return matchesSearch && matchesStatus && matchesType && matchesOwner && (property.propertyType === "multi_unit" || units.length >= 0);
    });
  }, [items, propertyOwnerFilter, propertySearchTerm, propertyStatusFilter, propertyTypeFilter]);
  const unitRows = useMemo(
    () => items.flatMap(({ property, units }) => units.map((unit) => ({ property, unit }))),
    [items]
  );
  const filteredUnitRows = useMemo(
    () => {
      const normalizedSearchTerm = unitSearchTerm.trim().toLowerCase();

      return unitRows.filter(({ property, unit }) => {
        const matchesProperty = unitPropertyFilter === "all" || property.id === unitPropertyFilter;
        const matchesStatus = unitStatusFilter === "all" || unit.status === unitStatusFilter;
        const matchesSearch =
          normalizedSearchTerm.length === 0 ||
          unit.unitNumber.toLowerCase().includes(normalizedSearchTerm) ||
          property.name.toLowerCase().includes(normalizedSearchTerm) ||
          property.city.toLowerCase().includes(normalizedSearchTerm);

        return matchesProperty && matchesStatus && matchesSearch;
      });
    },
    [unitPropertyFilter, unitRows, unitSearchTerm, unitStatusFilter]
  );

  function handlePropertyRowNavigation(propertyId: string): void {
    router.push(`/dashboard/properties/${propertyId}`);
  }

  function handleUnitRowNavigation(unitId: string): void {
    router.push(`/dashboard/units/${unitId}`);
  }

  function isInteractiveTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
      return false;
    }

    return target.closest("a, button, input, select, textarea, [role='menu']") !== null;
  }

  return (
    <div className="workspace-page space-y-6">
   
        <div className="workspace-heading">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#010a19]">Mes biens</h1>
            </div>
            <p className="mt-2 text-sm text-slate-500">
              {summary.totalProperties} biens, {summary.totalUnits} logements, {summary.occupancyRate}% d’occupation.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/dashboard/properties/add"
              className="hh-btn hh-btn-primary"
            >
              <UiIcon name="plus" /> Ajouter un bien
            </Link>
            <Link
              href="/dashboard/units/add"
              className="hh-btn hh-btn-outline"
            >
              <UiIcon name="plus" /> Ajouter un logement
            </Link>
          </div>
        </div>

        <div className="hh-tabs">
          <button
            type="button"
            onClick={() => setActiveTab("properties")}
            aria-pressed={activeTab === "properties"}
          >
            Biens
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("units")}
            aria-pressed={activeTab === "units"}
          >
            Logements
          </button>
        </div>

        <div className="space-y-6 p-6">
          {activeTab === "properties" ? (
            <>
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_220px_220px_220px] xl:items-end">
                <div>
                  <label className="mb-2 block text-sm font-medium text-[#010a19]">Rechercher un bien</label>
                  <input
                    type="search" aria-label="Rechercher · Nom, adresse, ville ou propriétaire"
                    value={propertySearchTerm}
                    onChange={(event) => setPropertySearchTerm(event.target.value)}
                    placeholder="Nom, adresse, ville ou propriétaire"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-[#010a19]">Statut</label>
                  <select
                    value={propertyStatusFilter}
                    onChange={(event) => setPropertyStatusFilter(event.target.value as PropertyStatusFilter)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
                  >
                    <option value="all">Tous</option>
                    <option value="active">Actifs</option>
                    <option value="archived">Archivés</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-[#010a19]">Type</label>
                  <select
                    value={propertyTypeFilter}
                    onChange={(event) => setPropertyTypeFilter(event.target.value as PropertyTypeFilter)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
                  >
                    <option value="all">Tous</option>
                    <option value="single_unit">Simple</option>
                    <option value="multi_unit">Multi-logements</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-[#010a19]">Propriétaire</label>
                  <select
                    value={propertyOwnerFilter}
                    onChange={(event) => setPropertyOwnerFilter(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
                  >
                    <option value="all">Tous les propriétaires</option>
                    {propertyOwnerOptions.map((owner) => (
                      <option key={owner.id} value={owner.id}>
                        {owner.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {items.length === 0 ? (
                <EmptyState title="Aucun bien" description="Commencez par créer le premier bien de votre portefeuille pour structurer votre exploitation.">
                  <Link
                    href="/dashboard/properties/add"
                    className="hh-btn hh-btn-primary mt-5"
                  >
                    <UiIcon name="plus" /> Ajouter un bien
                  </Link>
                </EmptyState>
              ) : filteredProperties.length === 0 ? (
                <EmptyState kind="filtered" description="Modifiez les filtres pour élargir la recherche." />
              ) : (
                <ResponsiveTable<PropertyWithUnitsView>
                  framed
                  keyExtractor={(item) => item.property.id}
                  data={filteredProperties}
                  onRowClick={(item) => handlePropertyRowNavigation(item.property.id)}
                  columns={[
                    {
                      header: "Bien",
                      render: (item) => (
                        <div>
                          <span className="font-semibold text-[#10213d] hover:text-[#0063fe] hover:underline">
                            {item.property.name}
                          </span>
                          <div className="mt-1 text-xs text-slate-500">{item.property.address}</div>
                        </div>
                      )
                    },
                    {
                      header: "Ville",
                      render: (item) => <span className="text-slate-600">{item.property.city}</span>
                    },
                    {
                      header: "Type",
                      render: (item) => <span className="text-slate-600">{formatPropertyTypeLabel(item.property.propertyType)}</span>
                    },
                    {
                      header: "Occupation",
                      className: "text-right",
                      render: (item) => {
                        const occupiedUnits = item.units.filter((unit) => unit.status === "occupied").length;
                        return item.units.length === 0 ? (
                          <span className="text-slate-500">Aucune unité</span>
                        ) : (
                          <div>
                            <div className="font-medium text-[#10213d]">{occupiedUnits}/{item.units.length} occupées</div>
                            <div className="mt-1 text-xs text-slate-500">{item.units.length - occupiedUnits} vacantes</div>
                          </div>
                        );
                      }
                    },
                    {
                      header: "Statut",
                      render: (item) => (
                        <StatusBadge tone={item.property.status === "active" ? "positive" : "neutral"}>{formatPropertyStatusLabel(item.property.status)}</StatusBadge>
                      )
                    }
                  ]}
                  renderMobileCard={(item) => {
                    const occupiedUnits = item.units.filter((unit) => unit.status === "occupied").length;
                    return (
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <h3 className="font-semibold text-[#010a19]">{item.property.name}</h3>
                            <p className="text-xs text-slate-500">{item.property.address}, {item.property.city}</p>
                          </div>
                          <StatusBadge tone={item.property.status === "active" ? "positive" : "neutral"}>{formatPropertyStatusLabel(item.property.status)}</StatusBadge>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
                          <div>Type: {formatPropertyTypeLabel(item.property.propertyType)}</div>
                          <div className="text-right">
                            {item.units.length === 0 ? "0 unités" : `${occupiedUnits}/${item.units.length} occupées`}
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
              )}
            </>
          ) : (
            <>
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_220px_220px_auto] xl:items-end">
                <div>
                  <label className="mb-2 block text-sm font-medium text-[#010a19]">Rechercher une unité</label>
                  <input
                    type="search" aria-label="Rechercher · Numéro, bien ou ville"
                    value={unitSearchTerm}
                    onChange={(event) => setUnitSearchTerm(event.target.value)}
                    placeholder="Numéro, bien ou ville"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-[#010a19]">Bien</label>
                  <select
                    value={unitPropertyFilter}
                    onChange={(event) => setUnitPropertyFilter(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
                  >
                    <option value="all">Tous les biens</option>
                    {propertyOptions.map(({ property }) => (
                      <option key={property.id} value={property.id}>
                        {property.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-[#010a19]">Statut</label>
                  <select
                    value={unitStatusFilter}
                    onChange={(event) => setUnitStatusFilter(event.target.value as UnitStatusFilter)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
                  >
                    <option value="all">Tous</option>
                    <option value="occupied">Occupées</option>
                    <option value="vacant">Libres</option>
                    <option value="inactive">Inactives</option>
                  </select>
                </div>
 
              </div>

              {unitRows.length === 0 ? (
                <EmptyState title="Aucune unité" description="Ajoutez une première unité à un bien existant pour démarrer le suivi locatif opérationnel.">
                  <Link
                    href="/dashboard/units/add"
                    className="hh-btn hh-btn-primary mt-5"
                  >
                    <UiIcon name="plus" /> Ajouter une unité
                  </Link>
                </EmptyState>
              ) : filteredUnitRows.length === 0 ? (
                <EmptyState kind="filtered" description="Modifiez les filtres pour élargir la recherche." />
              ) : (
                <ResponsiveTable<{ property: any; unit: any }>
                  framed
                  keyExtractor={(item) => item.unit.id}
                  data={filteredUnitRows}
                  onRowClick={(item) => handleUnitRowNavigation(item.unit.id)}
                  columns={[
                    {
                      header: "Logement",
                      render: (item) => (
                        <span className="font-semibold text-[#10213d] hover:text-[#0063fe] hover:underline">
                          {item.unit.unitNumber}
                        </span>
                      )
                    },
                    {
                      header: "Bien",
                      render: (item) => (
                        <span className="font-medium text-[#10213d] hover:text-[#0063fe] hover:underline">
                          {item.property.name}
                        </span>
                      )
                    },
                    {
                      header: "Ville",
                      render: (item) => <span className="text-slate-600">{item.property.city}</span>
                    },
                    {
                      header: "Loyer",
                      className: "text-right",
                      render: (item) => <span className="text-slate-600">{formatCurrencyAmount(item.unit.monthlyRentAmount, item.unit.currencyCode)}</span>
                    },
                    {
                      header: "Statut",
                      render: (item) => (
                        <StatusBadge tone={item.unit.status === "occupied" ? "positive" : "neutral"}>{formatUnitStatusLabel(item.unit.status)}</StatusBadge>
                      )
                    }
                  ]}
                  renderMobileCard={(item) => (
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <h3 className="font-semibold text-[#010a19]">Logement {item.unit.unitNumber}</h3>
                          <p className="text-xs text-slate-500">{item.property.name}</p>
                        </div>
                        <StatusBadge tone={item.unit.status === "occupied" ? "positive" : "neutral"}>{formatUnitStatusLabel(item.unit.status)}</StatusBadge>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
                        <div>Loyer: {formatCurrencyAmount(item.unit.monthlyRentAmount, item.unit.currencyCode)}</div>
                        <div className="text-right">Ville: {item.property.city}</div>
                      </div>
                    </div>
                  )}
                />
              )}
            </>
          )}
        </div>

    </div>
  );
}
