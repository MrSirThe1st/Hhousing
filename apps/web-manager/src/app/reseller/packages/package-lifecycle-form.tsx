"use client";

import { StandardSelect } from "@/components/standard-select";
import { PendingButton } from "@/components/universal-loading-state";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CommercialPackage } from "@hhousing/domain";

export function PackageLifecycleForm({ pkg }: { pkg: CommercialPackage }): React.ReactElement {
  const router = useRouter();
  const [name, setName] = useState(pkg.name);
  const [description, setDescription] = useState(pkg.description ?? "");
  const [status, setStatus] = useState(pkg.status);
  const [amount, setAmount] = useState(pkg.listPriceAmount?.toString() ?? "");
  const [currency, setCurrency] = useState(pkg.listPriceCurrency);
  const [period, setPeriod] = useState(pkg.billingPeriod);
  const [isDefault, setIsDefault] = useState(pkg.isDefault);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSave(): Promise<void> {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/reseller/packages/${encodeURIComponent(pkg.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          description: description.trim() || null,
          status,
          isDefault,
          listPriceAmount: amount.trim() === "" ? null : Number(amount),
          listPriceCurrency: currency,
          billingPeriod: period
        })
      });
      const body = (await response.json()) as { success: boolean; error?: string };
      if (!response.ok || !body.success) {
        setError(body.error ?? "Mise à jour impossible");
        return;
      }
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <input value={name} onChange={(event) => setName(event.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]" />
      <input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Description" className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]" />
      <input value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Tarif indicatif" className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]" />
      <StandardSelect value={currency} onChange={(event) => setCurrency(event.target.value as "USD" | "CDF")} className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]">
        <option value="USD">USD</option>
        <option value="CDF">CDF</option>
      </StandardSelect>
      <StandardSelect value={period} onChange={(event) => setPeriod(event.target.value as "monthly" | "yearly")} className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]">
        <option value="monthly">Mensuel</option>
        <option value="yearly">Annuel</option>
      </StandardSelect>
      <StandardSelect value={status} onChange={(event) => setStatus(event.target.value as "active" | "retired")} className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]">
        <option value="active">Disponible</option>
        <option value="retired">Retirée</option>
      </StandardSelect>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={isDefault} onChange={(event) => setIsDefault(event.target.checked)} />
        Offre par défaut pour l’inscription
      </label>
      <PendingButton pending={pending} type="button" onClick={() => void onSave()} className="hh-btn hh-btn-outline hh-btn-sm">
        Enregistrer l’offre
      </PendingButton>
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
