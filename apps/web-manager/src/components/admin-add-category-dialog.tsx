"use client";

import { PendingButton } from "@/components/universal-loading-state";
import UiIcon from "@/components/ui-icon";
import { useState } from "react";
import type { ServiceProviderCategory } from "@hhousing/domain";

interface AdminAddCategoryDialogProps {
  onCreated: (category: ServiceProviderCategory) => void;
  buttonClassName?: string;
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export default function AdminAddCategoryDialog({
  onCreated,
  buttonClassName
}: AdminAddCategoryDialogProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);

    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const slug = slugify(name);

    try {
      const response = await fetch("/api/admin/service-providers/categories", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, slug, sortOrder: 100 })
      });
      const result = (await response.json()) as {
        success?: boolean;
        error?: string;
        data?: ServiceProviderCategory;
      };
      if (!response.ok || !result.success || !result.data) {
        setError(result.error ?? "Impossible de créer la catégorie");
        return;
      }
      onCreated(result.data);
      setOpen(false);
      event.currentTarget.reset();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          buttonClassName ?? "hh-btn hh-btn-ghost hh-btn-sm"
        }
      >
        <UiIcon name="plus" /> Ajouter une catégorie
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="relative w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-lg dark:border-slate-700 dark:bg-[#0d1526]">
            <h3 className="text-base font-semibold text-[#010a19] dark:text-white">
              Nouvelle catégorie
            </h3>
            <form onSubmit={onSubmit} className="mt-4 space-y-3">
              {error ? (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              ) : null}
              <label className="block text-sm">
                <span className="mb-1 block text-slate-600 dark:text-slate-300">Nom</span>
                <input
                  name="name"
                  required
                  autoFocus
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-[#0d1526] dark:text-white"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="hh-btn hh-btn-outline"
                >
                  Annuler
                </button>
                <PendingButton pending={pending}
                  type="submit"
                  className="hh-btn hh-btn-primary hh-btn-admin"
                >
                  Enregistrer
                </PendingButton>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
