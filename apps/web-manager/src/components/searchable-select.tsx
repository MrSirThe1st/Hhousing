"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { filterSelectionOptions, type SelectionOption } from "./selection-options";

type CommonProps = {
  label: string;
  placeholder?: string;
  emptyMessage?: string;
  options: readonly SelectionOption[];
  className?: string;
  disabled?: boolean;
  loading?: boolean;
  invalid?: boolean;
  describedBy?: string;
  required?: boolean;
  id?: string;
  name?: string;
};

type Choice = { value: string; onChange: (value: string) => void };
type MultipleChoice = { values: readonly string[]; onChange: (values: string[]) => void; bulkActions?: boolean };

export function SearchableSelect(props: CommonProps & Choice) {
  const { value, onChange, ...common } = props;
  return <SearchableChoices {...common} selected={value ? [value] : []}
    onSelect={onChange} singleValue={value} />;
}

export function SearchableMultiSelect(props: CommonProps & MultipleChoice) {
  const { values, onChange, bulkActions, ...common } = props;
  return <SearchableChoices {...common} multiple selected={values}
    onSelect={(value) => onChange(values.includes(value) ? values.filter((id) => id !== value) : [...values, value])}
    onSelectAll={bulkActions ? (visible) => onChange([...new Set([...values, ...visible])]) : undefined}
    onClear={bulkActions ? () => onChange(values.filter((value) => common.options.some((option) => option.value === value && option.disabled))) : undefined} />;
}

function SearchableChoices({
  label, id, name, placeholder = "Sélectionner…", emptyMessage = "Aucun résultat", options,
  className, disabled, loading, invalid, describedBy, required, multiple, selected, onSelect, singleValue, onSelectAll, onClear
}: CommonProps & {
  multiple?: boolean;
  selected: readonly string[];
  onSelect: (value: string) => void;
  singleValue?: string;
  onSelectAll?: (values: string[]) => void;
  onClear?: () => void;
}) {
  const uid = useId();
  const listId = `${uid}-options`;
  const popup = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<CSSProperties>();
  const [query, setQuery] = useState("");
  const [activeValue, setActiveValue] = useState<string>();
  const matches = filterSelectionOptions(options, query);
  const enabled = matches.filter((option) => !option.disabled);
  const active = enabled.find((option) => option.value === activeValue) ?? enabled[0];
  const labels = selected.map((value) => options.find((option) => option.value === value)?.label ?? value);
  const blocked = disabled || loading;
  const expanded = open && !blocked;

  useEffect(() => {
    if (!expanded || !trigger.current) return;
    const anchor = trigger.current;
    function positionPopup() {
      const bounds = anchor.getBoundingClientRect();
      const below = window.innerHeight - bounds.bottom - 12;
      const above = bounds.top - 12;
      const openAbove = below < 240 && above > below;
      const width = Math.min(window.innerWidth - 24, Math.max(bounds.width, 208));
      setPosition({
        position: "fixed",
        width,
        left: Math.max(12, Math.min(bounds.left, window.innerWidth - width - 12)),
        top: openAbove ? undefined : bounds.bottom + 4,
        bottom: openAbove ? window.innerHeight - bounds.top + 4 : undefined,
        maxHeight: Math.max(84, openAbove ? above : below),
        "--field-accent": getComputedStyle(anchor).getPropertyValue("--field-accent")
      } as CSSProperties);
    }
    function closeOutside(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && !anchor.contains(target) && !popup.current?.contains(target)) setOpen(false);
    }
    positionPopup();
    window.addEventListener("resize", positionPopup);
    function onScroll(event: Event) {
      if (!(event.target instanceof Node) || !popup.current?.contains(event.target)) positionPopup();
    }
    document.addEventListener("scroll", onScroll, true);
    document.addEventListener("pointerdown", closeOutside);
    return () => {
      window.removeEventListener("resize", positionPopup);
      document.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("pointerdown", closeOutside);
    };
  }, [expanded]);

  useEffect(() => {
    if (expanded && position && !popup.current?.contains(document.activeElement)) search.current?.focus();
  }, [expanded, position]);

  function openList() {
    setPosition(undefined);
    setQuery("");
    setActiveValue(selected[0]);
    setOpen(true);
  }

  function close(returnFocus = false) {
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  }

  function choose(option: SelectionOption) {
    if (option.disabled || blocked) return;
    onSelect(option.value);
    if (!multiple) close(true);
  }

  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (active) choose(active);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!enabled.length) return;
      const index = active ? enabled.indexOf(active) : 0;
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = enabled[(index + step + enabled.length) % enabled.length];
      setActiveValue(next.value);
      document.getElementById(`${listId}-${matches.indexOf(next)}`)?.scrollIntoView({ block: "nearest" });
    }
  }

  return (
    <div className={`relative min-w-0 ${className ?? ""}`}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget) && !popup.current?.contains(event.relatedTarget)) close();
      }}>
      <button ref={trigger} id={id} type="button" className="hh-combobox w-full text-left"
        aria-label={`${label} : ${labels.join(", ") || placeholder}`}
        aria-expanded={expanded} aria-haspopup="listbox" aria-controls={expanded ? listId : undefined}
        aria-invalid={invalid} aria-describedby={describedBy} disabled={blocked}
        onClick={() => expanded ? close() : openList()}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            openList();
          }
        }}>
        <span className="block truncate">{loading ? "Chargement…" : labels.join(", ") || placeholder}</span>
      </button>
      {multiple && name && selected.map((value) => <input key={value} type="hidden" name={name} value={value} disabled={disabled} />)}
      {(required || (!multiple && name)) && (
        <input type="text" name={multiple ? undefined : name} value={multiple ? selected.join(",") : singleValue ?? ""}
          tabIndex={-1} aria-hidden="true" required={required} disabled={disabled}
          className="hh-bare pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
          onChange={() => {}} onInvalid={(event) => { event.preventDefault(); trigger.current?.focus(); openList(); }} />
      )}
      {expanded && position && createPortal(
        <div ref={popup} style={position}
          className="hh-fields hh-selection-popup z-[100] flex flex-col rounded-lg border p-2 shadow-lg"
          onKeyDown={(event) => {
            if (event.key === "Tab") {
              const actions = popup.current?.querySelectorAll("button:not(:disabled)");
              const last = actions?.length ? actions[actions.length - 1] : search.current;
              if ((event.shiftKey && event.target === search.current) || (!event.shiftKey && event.target === last)) {
                close(true);
              }
            }
            if (event.key === "Escape" && !event.defaultPrevented) {
              event.preventDefault();
              event.stopPropagation();
              close(true);
            }
          }}>
          <input ref={search} role="combobox" type="search" aria-label={`Rechercher · ${label}`}
            aria-autocomplete="list" aria-expanded="true" aria-controls={listId}
            aria-activedescendant={active ? `${listId}-${matches.indexOf(active)}` : undefined}
            placeholder="Rechercher…" className="mb-1 w-full shrink-0" value={query} onKeyDown={onSearchKey}
            onChange={(event) => { setQuery(event.target.value); setActiveValue(undefined); }} />
          {!matches.length && <p role="status" className="px-2 py-3 text-sm text-slate-500 dark:text-slate-400">{emptyMessage}</p>}
          <ul id={listId} role="listbox" aria-label={label} aria-multiselectable={multiple || undefined}
            className="min-h-0 max-h-56 overflow-y-auto">
            {matches.map((option, index) => (
              <li key={option.value} id={`${listId}-${index}`} role="option"
                aria-selected={selected.includes(option.value)} aria-disabled={option.disabled}
                className={`hh-selection-option cursor-pointer rounded-md px-3 py-2 text-sm ${option.disabled ? "opacity-50" : ""}`}
                data-active={active?.value === option.value}
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => { if (!option.disabled) setActiveValue(option.value); }}
                onClick={(event) => { event.preventDefault(); choose(option); }}>
                <span className="block break-words">{option.label}{selected.includes(option.value) && <span aria-hidden="true"> ✓</span>}</span>
                {option.description && <span className="block break-words text-xs text-slate-500 dark:text-slate-400">{option.description}</span>}
              </li>
            ))}
          </ul>
          {onSelectAll && onClear && (
            <div className="mt-1 flex flex-wrap gap-1 border-t border-inherit pt-1">
              <button type="button" className="hh-btn hh-btn-ghost hh-btn-sm" disabled={!enabled.length}
                onClick={() => onSelectAll(enabled.map((option) => option.value))}>Tout sélectionner (visible)</button>
              <button type="button" className="hh-btn hh-btn-ghost hh-btn-sm" disabled={!selected.length}
                onClick={onClear}>Vider</button>
            </div>
          )}
        </div>,
        trigger.current?.closest("dialog[open]") ?? document.body
      )}
    </div>
  );
}
