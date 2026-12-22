"use client";

import { PendingButton } from "@/components/universal-loading-state";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AdminInvoiceActions({
  invoiceId,
  status,
  compact = false
}: {
  invoiceId: string;
  status: string;
  compact?: boolean;
}): React.ReactElement | null {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status !== "issued") {
    return null;
  }

  async function run(action: "confirm_paid" | "void"): Promise<void> {
    if (action === "void" && !window.confirm("Annuler cette facture ?")) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/billing/invoices/${invoiceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action,
          voidReason: action === "void" ? "Annulée par l'admin plateforme" : null
        })
      });
      const body = (await response.json()) as { success: boolean; error?: string };
      if (!response.ok || !body.success) {
        setError(body.error ?? "Échec");
        return;
      }
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setBusy(false);
    }
  }

  const buttonClass = compact ? "hh-btn hh-btn-sm" : "hh-btn";

  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? "" : ""}`}>
      <PendingButton pending={busy} shared
        type="button"
        onClick={() => void run("confirm_paid")}
        className={`${buttonClass} hh-btn-primary hh-btn-success`}
      >
        Confirmer
      </PendingButton>
      <PendingButton pending={busy} shared
        type="button"
        onClick={() => void run("void")}
        className={`${buttonClass} hh-btn-outline`}
      >
        Annuler
      </PendingButton>
      {error ? <span role="alert" className="text-xs text-red-600">{error}</span> : null}
    </div>
  );
}
