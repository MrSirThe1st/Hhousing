"use client";

import { PendingButton } from "@/components/universal-loading-state";
import UiIcon from "@/components/ui-icon";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ServiceProviderCategoryWithCount } from "@hhousing/data-access";
import AdminAddCategoryDialog from "./admin-add-category-dialog";

interface AdminServiceProviderCategoriesPageClientProps {
  categories: ServiceProviderCategoryWithCount[];
}

export default function AdminServiceProviderCategoriesPageClient({
  categories
}: AdminServiceProviderCategoriesPageClientProps): React.ReactElement {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  async function onDelete(id: string, providerCount: number): Promise<void> {
    if (providerCount > 0) {
      setError("Impossible de supprimer une catégorie utilisée par des prestataires.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/service-providers/categories?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      const result = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !result.success) {
        setError(result.error ?? "Impossible de supprimer");
        return;
      }
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  async function onSaveEdit(id: string): Promise<void> {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/service-providers/categories", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, name: editName.trim() })
      });
      const result = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !result.success) {
        setError(result.error ?? "Impossible de modifier");
        return;
      }
      setEditingId(null);
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">{categories.length} catégorie(s)</p>
        <AdminAddCategoryDialog
          onCreated={() => router.refresh()}
          buttonClassName="hh-btn hh-btn-primary hh-btn-admin"
        />
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <div className="hh-table-frame overflow-x-auto">
        <table className="hh-table">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Catégorie</th>
              <th className="hh-number px-4 py-3">Artisans</th>
              <th className="hh-row-actions px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {categories.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-slate-500">
                  Aucune catégorie.
                </td>
              </tr>
            ) : (
              categories.map((category) => (
                <tr key={category.id}>
                  <td className="px-4 py-3">
                    {editingId === category.id ? (
                      <input
                        value={editName}
                        onChange={(event) => setEditName(event.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-1.5 dark:border-slate-700 dark:bg-[#0d1526] dark:text-white"
                      />
                    ) : (
                      <p className="font-medium text-[#010a19] dark:text-white">{category.name}</p>
                    )}
                  </td>
                  <td className="hh-number px-4 py-3 text-slate-600 dark:text-slate-300">
                    {category.providerCount}
                  </td>
                  <td className="hh-row-actions px-4 py-3 text-right">
                    {editingId === category.id ? (
                      <div className="flex justify-end gap-3">
                        <PendingButton pending={pending} shared
                          type="button"
                          onClick={() => void onSaveEdit(category.id)}
                          className="hh-btn hh-btn-sm hh-btn-primary hh-btn-admin"
                        >
                          Enregistrer
                        </PendingButton>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="hh-btn hh-btn-sm hh-btn-secondary"
                        >
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <div className="flex justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(category.id);
                            setEditName(category.name);
                          }}
                          className="hh-btn hh-btn-ghost hh-btn-sm hh-btn-muted"
                        >
                          <UiIcon name="pencil" /> Modifier
                        </button>
                        <PendingButton pending={pending} shared
                          type="button"
                          onClick={() => void onDelete(category.id, category.providerCount)}
                          className="hh-btn hh-btn-ghost hh-btn-sm hh-btn-destructive"
                        >
                          <UiIcon name="trash-2" /> Supprimer
                        </PendingButton>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

    </div>
  );
}
