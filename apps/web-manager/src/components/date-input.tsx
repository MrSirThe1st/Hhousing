"use client";

import { StandardSelect } from "@/components/standard-select";

import { frenchDate } from "@/lib/display-date";
import { useEffect, useId, useRef, useState, type ComponentPropsWithoutRef } from "react";

const months = Array.from({ length: 12 }, (_, month) =>
  new Date(2000, month, 1).toLocaleString("fr-FR", { month: "long" })
);

function isoDay(year: number, month: number, day: number): string {
  return [String(year).padStart(4, "0"), String(month + 1).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
}

type DateProps = Omit<ComponentPropsWithoutRef<"input">, "type" | "value" | "defaultValue" | "min" | "max"> & {
  value?: string;
  defaultValue?: string;
  min?: string;
  max?: string;
};

export default function DateInput({ value, defaultValue, className, name, onChange, ...props }: DateProps) {
  const editor = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [local, setLocal] = useState(defaultValue ?? "");
  const selected = value ?? local;
  const [cursor, setCursor] = useState<Date | null>(null);

  useEffect(() => {
    const form = input.current?.form;
    const reset = () => {
      setLocal(defaultValue ?? "");
      setDraft(null);
      setError("");
      editor.current?.setCustomValidity("");
    };
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [defaultValue]);

  useEffect(() => {
    if (cursor && !dialog.current?.open) dialog.current?.showModal();
  }, [cursor]);

  function open() {
    const today = new Date();
    const base = selected || isoDay(today.getFullYear(), today.getMonth(), today.getDate());
    const day = props.min && base < props.min ? props.min : props.max && base > props.max ? props.max : base;
    setCursor(new Date(day + "T12:00:00"));
  }

  function notify(iso: string) {
    const field = input.current!;
    // Use the native date setter so the original React change handler receives the ISO value.
    field.valueAsNumber = iso ? Date.parse(iso) : NaN;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function commit(iso: string) {
    notify(iso);
    setDraft(null);
    setError("");
    editor.current?.setCustomValidity("");
  }

  function edit(text: string) {
    if (!text) return commit("");
    const digits = text.replace(/[^0-9]/g, "").slice(0, 8);
    if (!digits) return commit("");
    const formatted = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
    const iso = formatted.split("/").reverse().join("-");
    // Browser date parsing rejects impossible dates without local time-zone conversions.
    const check = input.current!.cloneNode(false) as HTMLInputElement;
    check.value = iso;
    if (digits.length === 8 && check.value && check.validity.valid) return commit(iso);
    // Multi-step wizards validate state directly, outside native form submission.
    if (!editor.current?.form && selected) notify("");
    setDraft(formatted);
    setError("");
    editor.current?.setCustomValidity("Saisissez une date valide au format JJ/MM/AAAA.");
  }

  function choose(iso: string) {
    commit(iso);
    dialog.current?.close();
    editor.current?.focus();
  }

  const year = cursor?.getFullYear() ?? 2000;
  const month = cursor?.getMonth() ?? 0;
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();

  return (
    <span className="hh-date relative block min-w-0">
      <span className="relative block">
        <input {...props} ref={editor} lang="fr" type="text" inputMode="numeric" placeholder="JJ/MM/AAAA"
          value={draft ?? frenchDate(selected)} className={`hh-calendar-input ${className ?? ""}`}
          aria-invalid={error ? true : props["aria-invalid"]}
          aria-describedby={error ? errorId : props["aria-describedby"]}
          onChange={event => edit(event.target.value)}
          onInvalid={event => setError(event.currentTarget.validity.valueMissing ? "Renseignez une date." : event.currentTarget.validationMessage)}
          onBlur={event => { if (draft !== null) setError(event.currentTarget.validationMessage); }} />
        <input ref={input} type="date" hidden tabIndex={-1} name={name} value={value} defaultValue={defaultValue}
          min={props.min} max={props.max} step={props.step} disabled={props.disabled}
          onChange={event => { setLocal(event.target.value); onChange?.(event); }} />
        <button type="button" aria-label="Ouvrir le calendrier" title="Ouvrir le calendrier" aria-haspopup="dialog" disabled={props.disabled || props.readOnly}
          className="absolute inset-y-0 right-0 grid w-10 place-items-center text-slate-500" onClick={open}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M8 2v4M16 2v4M3 10h18" /><rect width="18" height="18" x="3" y="4" rx="2" />
          </svg>
        </button>
      </span>
      <dialog ref={dialog} onClose={() => setCursor(null)} aria-label="Choisir une date" lang="fr"
        className="hh-calendar m-auto w-80 max-w-[94vw] rounded-xl p-4 text-sm font-normal shadow-xl backdrop:bg-slate-950/30">
        {cursor && <>
          <span className="mb-3 flex items-center gap-2">
            <button type="button" aria-label="Mois précédent" title="Mois précédent" className="p-2" onClick={() => setCursor(new Date(year, month - 1, 1))}>‹</button>
            <StandardSelect aria-label="Mois" value={month} className="flex-1" onChange={e => setCursor(new Date(year, Number(e.target.value), 1))}>
              {months.map((name, index) => <option key={name} value={index}>{name}</option>)}
            </StandardSelect>
            <StandardSelect aria-label="Année" value={year} onChange={e => setCursor(new Date(Number(e.target.value), month, 1))}>
              {Array.from({ length: 201 }, (_, i) => year - 100 + i).map(y => <option key={y}>{y}</option>)}
            </StandardSelect>
            <button type="button" aria-label="Mois suivant" title="Mois suivant" className="p-2" onClick={() => setCursor(new Date(year, month + 1, 1))}>›</button>
          </span>
          <span className="grid grid-cols-7 gap-1 text-center">
            {["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"].map(day => <span key={day} className="text-xs text-slate-500">{day}</span>)}
            {Array.from({ length: days }, (_, index) => {
              const day = index + 1;
              const iso = isoDay(year, month, day);
              return <button key={iso} type="button" aria-label={`${day} ${months[month]} ${year}`}
                aria-pressed={iso === selected} disabled={!!((props.min && iso < props.min) || (props.max && iso > props.max))}
                style={day === 1 ? { gridColumnStart: offset + 1 } : undefined}
                className="h-9 rounded-lg hover:bg-slate-100 hover:text-slate-900 aria-pressed:bg-primary aria-pressed:text-white disabled:opacity-30"
                onClick={() => choose(iso)}>{day}</button>;
            })}
          </span>
          <span className="mt-4 flex justify-between font-medium">
            <button type="button" onClick={() => choose("")}>Effacer</button>
            <button type="button" onClick={() => dialog.current?.close()}>Fermer</button>
          </span>
        </>}
      </dialog>
      {error && <span id={errorId} role="alert" className="hh-error mt-1 block text-sm">{error}</span>}
    </span>
  );
}
