"use client";

import { StandardSelect } from "@/components/standard-select";
import { PendingButton } from "@/components/universal-loading-state";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Reseller } from "@hhousing/domain";

export function ResellerSettingsForms({
  tab,
  reseller,
  packages
}: {
  tab: "organisation" | "personnalisation" | "inscription" | "assistance";
  reseller: Reseller;
  packages: Array<{ id: string; name: string; isDefault: boolean }>;
}): React.ReactElement {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    displayName: reseller.displayName,
    legalName: reseller.legalName ?? "",
    contactEmail: reseller.contactEmail ?? "",
    contactPhone: reseller.contactPhone ?? "",
    address: reseller.address ?? "",
    city: reseller.city ?? "",
    country: reseller.country ?? "",
    primaryColor: reseller.primaryColor ?? "",
    logoUrl: reseller.logoUrl ?? "",
    logoDarkUrl: reseller.logoDarkUrl ?? "",
    faviconUrl: reseller.faviconUrl ?? "",
    customerRegistrationMode: reseller.customerRegistrationMode,
    defaultPackageId: packages.find((pkg) => pkg.isDefault)?.id ?? "",
    supportEmail: reseller.supportEmail ?? "",
    supportPhone: reseller.supportPhone ?? "",
    supportHours: reseller.supportHours ?? ""
  });

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);
    setMessage(null);
    const payload: Record<string, unknown> = {};
    if (tab === "organisation") {
      Object.assign(payload, {
        displayName: form.displayName,
        legalName: form.legalName || null,
        contactEmail: form.contactEmail || null,
        contactPhone: form.contactPhone || null,
        address: form.address || null,
        city: form.city || null,
        country: form.country || null
      });
    }
    if (tab === "personnalisation") {
      Object.assign(payload, {
        primaryColor: form.primaryColor || null,
        logoUrl: form.logoUrl || null,
        logoDarkUrl: form.logoDarkUrl || null,
        faviconUrl: form.faviconUrl || null
      });
    }
    if (tab === "inscription") {
      Object.assign(payload, {
        customerRegistrationMode: form.customerRegistrationMode,
        defaultPackageId: form.defaultPackageId || undefined
      });
    }
    if (tab === "assistance") {
      Object.assign(payload, {
        supportEmail: form.supportEmail || null,
        supportPhone: form.supportPhone || null,
        supportHours: form.supportHours || null
      });
    }
    try {
      const response = await fetch("/api/reseller/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload)
      });
      const body = (await response.json()) as { success: boolean; error?: string };
      if (!response.ok || !body.success) {
        setError(body.error ?? "Enregistrement impossible");
        return;
      }
      setMessage("Paramètres enregistrés.");
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="hh-card hh-fields space-y-3">
      {tab === "organisation" ? (
        <>
          <input value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} placeholder="Nom commercial" className="w-full rounded-lg border px-3 py-2 text-sm" />
          <input value={form.legalName} onChange={(event) => setForm({ ...form, legalName: event.target.value })} placeholder="Raison sociale" className="w-full rounded-lg border px-3 py-2 text-sm" />
          <input value={form.contactEmail} onChange={(event) => setForm({ ...form, contactEmail: event.target.value })} placeholder="E-mail commercial" className="w-full rounded-lg border px-3 py-2 text-sm" />
          <input value={form.contactPhone} onChange={(event) => setForm({ ...form, contactPhone: event.target.value })} placeholder="Téléphone" className="w-full rounded-lg border px-3 py-2 text-sm" />
          <input value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} placeholder="Adresse" className="w-full rounded-lg border px-3 py-2 text-sm" />
          <input value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} placeholder="Ville" className="w-full rounded-lg border px-3 py-2 text-sm" />
          <input value={form.country} onChange={(event) => setForm({ ...form, country: event.target.value })} placeholder="Pays" className="w-full rounded-lg border px-3 py-2 text-sm" />
        </>
      ) : null}
      {tab === "personnalisation" ? (
        <>
          <input value={form.primaryColor} onChange={(event) => setForm({ ...form, primaryColor: event.target.value })} placeholder="#0063FE" className="w-full rounded-lg border px-3 py-2 text-sm" />
          <input value={form.logoUrl} onChange={(event) => setForm({ ...form, logoUrl: event.target.value })} placeholder="URL du logo" className="w-full rounded-lg border px-3 py-2 text-sm" />
          <input value={form.logoDarkUrl} onChange={(event) => setForm({ ...form, logoDarkUrl: event.target.value })} placeholder="URL du logo sombre" className="w-full rounded-lg border px-3 py-2 text-sm" />
          <input value={form.faviconUrl} onChange={(event) => setForm({ ...form, faviconUrl: event.target.value })} placeholder="URL du favicon" className="w-full rounded-lg border px-3 py-2 text-sm" />
        </>
      ) : null}
      {tab === "inscription" ? (
        <>
          <StandardSelect value={form.customerRegistrationMode} onChange={(event) => setForm({ ...form, customerRegistrationMode: event.target.value as Reseller["customerRegistrationMode"] })} className="w-full rounded-lg border px-3 py-2 text-sm">
            <option value="invitation_only">Invitation uniquement</option>
            <option value="public">Inscription publique</option>
            <option value="both">Les deux</option>
          </StandardSelect>
          <StandardSelect value={form.defaultPackageId} onChange={(event) => setForm({ ...form, defaultPackageId: event.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm">
            <option value="">Offre par défaut</option>
            {packages.map((pkg) => (
              <option key={pkg.id} value={pkg.id}>{pkg.name}</option>
            ))}
          </StandardSelect>
        </>
      ) : null}
      {tab === "assistance" ? (
        <>
          <input value={form.supportEmail} onChange={(event) => setForm({ ...form, supportEmail: event.target.value })} placeholder="E-mail d’assistance" className="w-full rounded-lg border px-3 py-2 text-sm" />
          <input value={form.supportPhone} onChange={(event) => setForm({ ...form, supportPhone: event.target.value })} placeholder="Téléphone d’assistance" className="w-full rounded-lg border px-3 py-2 text-sm" />
          <input value={form.supportHours} onChange={(event) => setForm({ ...form, supportHours: event.target.value })} placeholder="Horaires" className="w-full rounded-lg border px-3 py-2 text-sm" />
        </>
      ) : null}
      <PendingButton pending={pending} type="submit" className="hh-btn hh-btn-primary">Enregistrer</PendingButton>
      {message ? <p className="text-sm text-emerald-600">{message}</p> : null}
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
    </form>
  );
}
