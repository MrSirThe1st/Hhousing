"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import UiIcon from "./ui-icon";

export function FinancialDocumentDialog({ title, onClose, busy, wide, children }: {
  title: string; onClose: () => void; busy?: boolean; wide?: boolean; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return <dialog ref={dialog} aria-labelledby={id}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    className={`hh-fields fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl backdrop:bg-slate-950/55 sm:p-6 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${wide ? "max-w-3xl" : "max-w-lg"}`}>
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 id={id} className="text-lg font-semibold">{title}</h2>
      <button type="button" aria-label="Fermer" title="Fermer" disabled={busy} onClick={onClose}
        className="hh-btn hh-btn-ghost hh-btn-icon"><UiIcon name="x" /></button>
    </div>
    {children}
  </dialog>;
}
