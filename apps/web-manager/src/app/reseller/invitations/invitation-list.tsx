"use client";

import UniversalLoadingState from "../../../components/universal-loading-state";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ResellerCustomerInvitation } from "@hhousing/domain";

function statusLabel(status: ResellerCustomerInvitation["status"]): string {
  switch (status) {
    case "pending":
      return "En attente";
    case "accepted":
      return "Acceptée";
    case "expired":
      return "Expirée";
    case "revoked":
      return "Révoquée";
    default:
      return status;
  }
}

export function InvitationList({
  invitations
}: {
  invitations: ResellerCustomerInvitation[];
}): React.ReactElement {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function revoke(id: string): Promise<void> {
    setBusyId(id);
    try {
      const response = await fetch(`/api/reseller/invitations/${id}/revoke`, {
        method: "POST"
      });
      const body = (await response.json()) as { success: boolean };
      if (body.success) {
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  const pending = invitations.filter((row) => row.status === "pending");
  const accepted = invitations.filter((row) => row.status === "accepted");
  const other = invitations.filter(
    (row) => row.status !== "pending" && row.status !== "accepted"
  );

  function renderTable(rows: ResellerCustomerInvitation[], showRevoke: boolean) {
    if (rows.length === 0) {
      return null;
    }
    return (
      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
          <tr>
            <th className="px-4 py-3">Organisation</th>
            <th className="px-4 py-3">Contact</th>
            <th className="px-4 py-3">Statut</th>
            <th className="px-4 py-3">Expiration</th>
            {showRevoke ? <th className="px-4 py-3" /> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="px-4 py-3 font-medium text-[#010a19] dark:text-white">
                {row.organizationName}
              </td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{row.contactEmail}</td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                {statusLabel(row.status)}
              </td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                {new Date(row.expiresAtIso).toLocaleString("fr-FR")}
              </td>
              {showRevoke ? (
                <td className="px-4 py-3 text-right">
                  {row.status === "pending" ? (
                    <button
                      type="button"
                      disabled={busyId === row.id}
                      onClick={() => {
                        void revoke(row.id);
                      }}
                      className="text-sm text-red-600 hover:underline disabled:opacity-50"
                    >
                      {busyId === row.id && <UniversalLoadingState size="button" className="mr-2" />}
                      Révoquer
                    </button>
                  ) : null}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <div className="space-y-6">
      <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0d1526]">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-[#010a19] dark:text-white">En attente</h2>
        </div>
        {pending.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">Aucune invitation en attente.</p>
        ) : (
          renderTable(pending, true)
        )}
      </section>
      <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0d1526]">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-[#010a19] dark:text-white">Acceptées</h2>
        </div>
        {accepted.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">Aucune invitation acceptée.</p>
        ) : (
          renderTable(accepted, false)
        )}
      </section>
      {other.length > 0 ? (
        <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0d1526]">
          <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-[#010a19] dark:text-white">Autres</h2>
          </div>
          {renderTable(other, false)}
        </section>
      ) : null}
    </div>
  );
}