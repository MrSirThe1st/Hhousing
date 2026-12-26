"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import DateInput from "./date-input";
import { StandardSelect } from "./standard-select";
import UiIcon from "./ui-icon";

export type DocumentPeriod = { preset: "all" | "month" | "previous" | "year" | "custom"; from: string; to: string };
export const ALL_DOCUMENT_PERIODS: DocumentPeriod = { preset: "all", from: "", to: "" };

export function documentDateMatches(date: string | null, period: DocumentPeriod, now = new Date()): boolean {
  if (period.preset === "all") return true;
  const day = date?.slice(0, 10) ?? "";
  if (period.preset === "custom") {
    return (!period.from || (!!day && day >= period.from)) && (!period.to || (!!day && day <= period.to));
  }
  const year = now.getFullYear();
  if (period.preset === "year") return day.startsWith(String(year) + "-");
  const month = new Date(year, now.getMonth() - (period.preset === "previous" ? 1 : 0), 1);
  return day.startsWith(`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}-`);
}

export function FinancialDocumentFilters({
  search, onSearch, placeholder, period, onPeriod, periodLabel, secondary
}: {
  search: string; onSearch: (value: string) => void; placeholder: string;
  period: DocumentPeriod; onPeriod: (value: DocumentPeriod) => void; periodLabel: string;
  secondary?: ReactNode;
}) {
  const id = useId();
  const invalidRange = period.from && period.to && period.from > period.to;
  return <div className="space-y-3">
    <div className="flex flex-wrap items-end gap-3">
      <label className="min-w-0 basis-full text-sm sm:flex-1">
        <span className="mb-1 block font-medium">Rechercher</span>
        <input type="search" className="hh-filter-input w-full" placeholder={placeholder}
          value={search} onChange={event => onSearch(event.target.value)} />
      </label>
      <label className="min-w-0 flex-1 text-sm sm:flex-none">
        <span className="mb-1 block font-medium">{periodLabel}</span>
        <StandardSelect className="w-full" value={period.preset}
          onChange={event => onPeriod({ ...period, preset: event.target.value as DocumentPeriod["preset"] })}>
          <option value="month">Ce mois</option>
          <option value="previous">Mois dernier</option>
          <option value="year">Cette année</option>
          <option value="all">Toutes les périodes</option>
          <option value="custom">Période personnalisée</option>
        </StandardSelect>
      </label>
      {secondary}
    </div>
    {period.preset === "custom" && <div className="flex flex-wrap items-end gap-3">
      <div>
        <label htmlFor={`${id}-from`} className="mb-1 block text-sm">Du</label>
        <DateInput id={`${id}-from`} value={period.from} onChange={event => onPeriod({ ...period, from: event.target.value })} />
      </div>
      <div>
        <label htmlFor={`${id}-to`} className="mb-1 block text-sm">Au</label>
        <DateInput id={`${id}-to`} value={period.to} onChange={event => onPeriod({ ...period, to: event.target.value })} />
      </div>
      {invalidRange && <p role="alert" className="hh-error text-sm">La date de fin doit suivre la date de début.</p>}
    </div>}
  </div>;
}

export function DocumentFilterPopover({ count, onOpen, onApply, onReset, children }: {
  count: number; onOpen: () => void; onApply: () => void; onReset: () => void; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return <div className="relative shrink-0" onKeyDown={event => {
    if (event.key === "Escape" && open) { event.stopPropagation(); close(); }
  }}>
    <button ref={trigger} type="button" className="hh-btn hh-btn-outline" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => { if (open) close(); else { onOpen(); setOpen(true); } }}>
      <UiIcon name="filter" /> Filtres {count > 0 && <span className="rounded-full bg-[color-mix(in_srgb,var(--brand-primary,var(--color-primary))_10%,transparent)] px-2 text-xs text-[var(--brand-primary,var(--color-primary))]">{count}</span>}
    </button>
    {open && <div id={id} role="region" aria-label="Filtres supplémentaires"
      className="hh-card absolute right-0 z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] space-y-3 shadow-lg">
      {children}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="hh-btn hh-btn-ghost hh-btn-sm" onClick={() => { onReset(); close(); }}>Réinitialiser</button>
        <button type="button" className="hh-btn hh-btn-primary hh-btn-sm" onClick={() => { onApply(); close(); }}>Appliquer</button>
      </div>
    </div>}
  </div>;
}
