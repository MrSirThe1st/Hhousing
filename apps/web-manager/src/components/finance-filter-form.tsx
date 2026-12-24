"use client";

import { SearchableSelect } from "@/components/searchable-select";

import UniversalLoadingState, { PendingButton } from "./universal-loading-state";
import DateInput from "./date-input";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { FinanceFilters, FinanceOwnerOption, FinancePropertyOption } from "../lib/finance-reporting.types";
import {
  FILTER_BAR_CLASS,
  FILTER_DATE_CLASS,
  FILTER_FIELD_ACTION_CLASS,
  FILTER_FIELD_DATE_CLASS,
  FILTER_FIELD_GROW_CLASS,
  FILTER_LABEL_CLASS,
  FILTER_RESET_BUTTON_CLASS,
  FILTER_SELECT_CLASS
} from "../lib/filter-field-classes";

const DATE_DEBOUNCE_MS = 350;

interface FinanceFilterFormProps {
  actionPath: string;
  filters: FinanceFilters;
  propertyOptions: FinancePropertyOption[];
  ownerOptions?: FinanceOwnerOption[];
}

function buildFinanceHref(
  actionPath: string,
  next: { propertyId: string; ownerId: string; from: string; to: string }
): string {
  const params = new URLSearchParams();
  if (next.propertyId) params.set("propertyId", next.propertyId);
  if (next.ownerId) params.set("ownerId", next.ownerId);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  const query = params.toString();
  return query.length > 0 ? `${actionPath}?${query}` : actionPath;
}

export default function FinanceFilterForm({
  actionPath,
  filters,
  propertyOptions,
  ownerOptions = []
}: FinanceFilterFormProps): React.ReactElement {
  const router = useRouter();
  const [resetting, setResetting] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [propertyId, setPropertyId] = useState(filters.propertyId ?? "");
  const [ownerId, setOwnerId] = useState(filters.ownerId ?? "");
  const [from, setFrom] = useState(filters.from);
  const [to, setTo] = useState(filters.to);
  const dateDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setPropertyId(filters.propertyId ?? "");
    setOwnerId(filters.ownerId ?? "");
    setFrom(filters.from);
    setTo(filters.to);
  }, [filters.propertyId, filters.ownerId, filters.from, filters.to]);

  useEffect(() => {
    return () => {
      if (dateDebounceRef.current) {
        clearTimeout(dateDebounceRef.current);
      }
    };
  }, []);

  function navigateTo(next: { propertyId: string; ownerId: string; from: string; to: string }): void {
    setResetting(false);
    startTransition(() => {
      router.push(buildFinanceHref(actionPath, next), { scroll: false });
    });
  }

  function handlePropertyChange(nextPropertyId: string): void {
    setPropertyId(nextPropertyId);
    navigateTo({ propertyId: nextPropertyId, ownerId, from, to });
  }

  function handleOwnerChange(nextOwnerId: string): void {
    setOwnerId(nextOwnerId);
    navigateTo({ propertyId, ownerId: nextOwnerId, from, to });
  }

  function scheduleDateNavigation(nextFrom: string, nextTo: string): void {
    if (dateDebounceRef.current) {
      clearTimeout(dateDebounceRef.current);
    }
    dateDebounceRef.current = setTimeout(() => {
      navigateTo({ propertyId, ownerId, from: nextFrom, to: nextTo });
    }, DATE_DEBOUNCE_MS);
  }

  function handleFromChange(nextFrom: string): void {
    setFrom(nextFrom);
    scheduleDateNavigation(nextFrom, to);
  }

  function handleToChange(nextTo: string): void {
    setTo(nextTo);
    scheduleDateNavigation(from, nextTo);
  }

  function handleReset(): void {
    if (dateDebounceRef.current) {
      clearTimeout(dateDebounceRef.current);
    }
    setPropertyId("");
    setResetting(true);
    startTransition(() => {
      router.push(actionPath, { scroll: false });
    });
  }

  return (
    <>
      <div className={FILTER_BAR_CLASS}>
        {ownerOptions.length > 0 ? (
          <div className={FILTER_FIELD_GROW_CLASS}>
            <label className={FILTER_LABEL_CLASS} htmlFor="finance-owner">
              Propriétaire
            </label>
            <SearchableSelect
              label="Propriétaire"
              id="finance-owner"
              value={ownerId}
              disabled={isPending}
              placeholder={"Tous les propriétaires"}
              onChange={(choice) => handleOwnerChange(choice)}
              options={[
                { value: "", label: "Tous les propriétaires" },
                ...ownerOptions.map((owner) => ({ value: owner.id, label: owner.name }))
              ]}
            />
          </div>
        ) : null}
        <div className={FILTER_FIELD_GROW_CLASS}>
          <label className={FILTER_LABEL_CLASS} htmlFor="finance-property">
            Propriété
          </label>
          <SearchableSelect
            label="Bien"
            id="finance-property"
            value={propertyId}
            disabled={isPending}
            placeholder={"Toutes les propriétés"}
            onChange={(choice) => handlePropertyChange(choice)}
            options={[
              { value: "", label: "Toutes les propriétés" },
              ...propertyOptions.map((property) => ({ value: property.id, label: property.name }))
            ]}
          />
        </div>

        <div className={FILTER_FIELD_DATE_CLASS}>
          <label className={FILTER_LABEL_CLASS} htmlFor="finance-from">
            Du
          </label>
          <DateInput
            id="finance-from"
            value={from}
            onChange={(event) => handleFromChange(event.target.value)}
            disabled={isPending}
            className={FILTER_DATE_CLASS}
          />
        </div>

        <div className={FILTER_FIELD_DATE_CLASS}>
          <label className={FILTER_LABEL_CLASS} htmlFor="finance-to">
            Au
          </label>
          <DateInput
            id="finance-to"
            value={to}
            onChange={(event) => handleToChange(event.target.value)}
            disabled={isPending}
            className={FILTER_DATE_CLASS}
          />
        </div>

        <div className={"relative " + FILTER_FIELD_ACTION_CLASS}>
          <label className={`${FILTER_LABEL_CLASS} invisible`} aria-hidden>
            Actions
          </label>
          <PendingButton pending={isPending && resetting}
            type="button"
            onClick={handleReset}
            disabled={isPending}
            className={`w-full ${FILTER_RESET_BUTTON_CLASS}`}
          >
            Réinitialiser
          </PendingButton>
          {isPending && !resetting && <UniversalLoadingState size="compact" minHeightClassName="min-h-0" className="absolute right-0 top-0 pointer-events-none" />}
        </div>
      </div>
    </>
  );
}
