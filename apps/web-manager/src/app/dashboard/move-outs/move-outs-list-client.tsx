"use client";

import StatusBadge from "@/components/status-badge";
import { useState } from "react";
import Link from "next/link";
import type { MoveOutListItem } from "@hhousing/data-access";

type FilterTab = "all" | "active" | "done" | "cancelled";

interface MoveOutsListClientProps {
  initialMoveOuts: MoveOutListItem[];
}

function statusLabel(status: MoveOutListItem["status"]): React.ReactElement {
  if (status === "planned") return <StatusBadge tone="pending">Fin prévue</StatusBadge>;
  if (status === "completed" || status === "closed") return <StatusBadge tone="positive">Terminée</StatusBadge>;
  return <StatusBadge>{status === "cancelled" ? "Annulée" : status}</StatusBadge>;
}

function formatDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  });
}

function formatMoney(amount: number | null, currencyCode: string | null): string {
  if (amount === null) return "—";
  return `${amount.toLocaleString("fr-FR")} ${currencyCode ?? ""}`.trim();
}

export default function MoveOutsListClient({ initialMoveOuts }: MoveOutsListClientProps): React.ReactElement {
  const [tab, setTab] = useState<FilterTab>("all");

  const filtered = initialMoveOuts.filter((mo) => {
    if (tab === "active") return mo.status === "planned" || mo.status === "draft" || mo.status === "confirmed";
    if (tab === "done") return mo.status === "completed" || mo.status === "closed";
    if (tab === "cancelled") return mo.status === "cancelled";
    return true;
  });

  const tabs: Array<{ id: FilterTab; label: string }> = [
    { id: "all", label: "Tous" },
    { id: "active", label: "En cours" },
    { id: "done", label: "Terminées" },
    { id: "cancelled", label: "Annulées" }
  ];

  return (
    <div>
      <div className="mb-4 hh-tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            aria-pressed={tab === t.id}
          >
            {t.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-sm text-gray-500">
            Aucune fin de location dans cette vue. Démarrez depuis un bail actif.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-gray-200 bg-white">
          <table className="hh-table">
            <thead>
              <tr className="border-b border-gray-100 text-left">
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Locataire</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Bien</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Départ</th>
                <th className="hh-number px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">À rembourser</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Statut</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((mo) => (
                <tr key={mo.moveOutId} className="border-b border-gray-50 last:border-0">
                  <td className="px-4 py-3 font-medium text-[#010a19]">{mo.tenantFullName}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {[mo.propertyName, mo.unitLabel].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(mo.departureEffectiveDate)}</td>
                  <td className="hh-number px-4 py-3 text-slate-600">{formatMoney(mo.depositRefundAmount, mo.currencyCode)}</td>
                  <td className="px-4 py-3">{statusLabel(mo.status)}</td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/dashboard/leases/${mo.leaseId}`} className="text-sm font-medium text-[#0063fe] hover:underline">
                      Voir le bail
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
