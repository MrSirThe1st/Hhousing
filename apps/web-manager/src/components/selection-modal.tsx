"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { filterSelectionOptions, type SelectionOption } from "./selection-options";

interface SelectionModalProps {
  title: string;
  options: readonly SelectionOption[];
  value: string;
  onSelect: (value: string) => void;
  onConfirm: () => void;
  onClose: () => void;
  filters?: ReactNode;
  loading?: boolean;
}

export function SelectionModal({
  title, options, value, onSelect, onConfirm, onClose, filters, loading
}: SelectionModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const radioName = useId();
  const [query, setQuery] = useState("");
  const matches = filterSelectionOptions(options, query);
  const ready = matches.some((option) => option.value === value && !option.disabled);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="hh-fields fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-2xl overflow-visible rounded-xl bg-white text-slate-900 shadow-xl backdrop:bg-slate-900/55 dark:bg-slate-900 dark:text-slate-100">
      <div className="flex max-h-[85dvh] flex-col">
        <div className="space-y-3 border-b border-slate-200 px-4 py-4 dark:border-slate-700 sm:px-6">
          <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
          {filters}
          <input autoFocus type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            className="w-full" aria-label="Rechercher dans la liste" placeholder="Rechercher…" />
        </div>
        <fieldset className="min-h-24 overflow-y-auto px-4 py-2 sm:px-6">
          <legend className="sr-only">{title}</legend>
          {loading ? <p role="status" className="py-3 text-sm">Chargement…</p> :
            !matches.length ? <p role="status" className="py-3 text-sm">Aucun résultat</p> :
            matches.map((option) => (
              <label key={option.value} className="hh-selection-option my-1 flex items-start gap-3 rounded-md p-3"
                data-active={value === option.value}>
                <input type="radio" name={radioName} checked={value === option.value} disabled={option.disabled}
                  onChange={() => onSelect(option.value)} className="mt-1 accent-[var(--brand-primary,var(--color-primary))]" />
                <span className="min-w-0 break-words">
                  <span className="block text-sm font-medium">{option.label}</span>
                  {option.description && <span className="block text-xs text-slate-500 dark:text-slate-400">{option.description}</span>}
                </span>
              </label>
            ))}
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-4 dark:border-slate-700 sm:px-6">
          <button type="button" onClick={onClose} className="hh-btn hh-btn-outline">Annuler</button>
          <button type="button" onClick={onConfirm} disabled={loading || !ready} className="hh-btn hh-btn-primary">Confirmer la sélection</button>
        </div>
      </div>
    </dialog>
  );
}
