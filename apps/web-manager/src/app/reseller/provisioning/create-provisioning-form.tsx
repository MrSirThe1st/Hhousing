"use client";

import UniversalLoadingState from "../../../components/universal-loading-state";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function CreateProvisioningForm({
  packages
}: {
  packages: Array<{ id: string; name: string; code: string }>;
}): React.ReactElement {
  const router = useRouter();
  const [organizationName, setOrganizationName] = useState("");
  const [packageId, setPackageId] = useState(packages[0]?.id ?? "");
  const [contactEmail, setContactEmail] = useState("");
  const [contactName, setContactName] = useState("");
  const [adminRole, setAdminRole] = useState<"operator">(
    "operator"
  );
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/reseller/provisioning-requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          organizationName,
          packageId,
          contactEmail,
          contactName: contactName.trim() || null,
          adminRole
        })
      });
      const body = (await response.json()) as { success: boolean; error?: string };
      if (!response.ok || !body.success) {
        setError(body.error ?? "Demande impossible");
        return;
      }
      setOrganizationName("");
      setContactEmail("");
      setContactName("");
      setMessage("Demande envoyée.");
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        void onSubmit(event);
      }}
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1526]"
    >
      <h2 className="text-sm font-semibold text-[#010a19] dark:text-white">
        Nouvelle demande
      </h2>
      <div className="grid gap-3 md:grid-cols-2">
        <input
          required
          value={organizationName}
          onChange={(event) => setOrganizationName(event.target.value)}
          placeholder="Nom de l'organisation"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0a1120] dark:text-white"
        />
        <select
          required
          value={packageId}
          onChange={(event) => setPackageId(event.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0a1120] dark:text-white"
        >
          {packages.length === 0 ? (
            <option value="">Aucune offre disponible</option>
          ) : (
            packages.map((pkg) => (
              <option key={pkg.id} value={pkg.id}>
                {pkg.name} ({pkg.code})
              </option>
            ))
          )}
        </select>
        <input
          required
          type="email"
          value={contactEmail}
          onChange={(event) => setContactEmail(event.target.value)}
          placeholder="E-mail du contact admin"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0a1120] dark:text-white"
        />
        <input
          value={contactName}
          onChange={(event) => setContactName(event.target.value)}
          placeholder="Nom du contact (optionnel)"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0a1120] dark:text-white"
        />
        <select
          value={adminRole}
          onChange={(event) =>
            setAdminRole(event.target.value as "operator")
          }
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0a1120] dark:text-white"
        >
          <option value="operator">Opérateur</option>
        </select>
      </div>
      <button
        type="submit"
        disabled={pending || packages.length === 0}
        className="rounded-lg bg-[#010a19] px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:bg-white dark:text-[#010a19]"
      >
        {pending && <UniversalLoadingState size="button" className="mr-2" />}
        {pending ? "Envoi…" : "Demander le provisionnement"}
      </button>
      {message ? <p className="text-sm text-emerald-600">{message}</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </form>
  );
}
