"use client";

import { PendingButton } from "@/components/universal-loading-state";
import StatusBadge from "@/components/status-badge";
import EmptyState from "@/components/empty-state";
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
  invitations,
  packageNames,
  canMutate
}: {
  invitations: ResellerCustomerInvitation[];
  packageNames: Record<string, string>;
  canMutate: boolean;
}): React.ReactElement {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function mutate(id: string, action: "revoke" | "resend"): Promise<void> {
    if (action === "revoke" && !window.confirm("Révoquer cette invitation ?")) {
      return;
    }
    setBusyId(id);
    setError(null);
    try {
      const response = await fetch(`/api/reseller/invitations/${id}/${action}`, { method: "POST" });
      const body = (await response.json()) as { success: boolean; error?: string };
      if (!body.success) {
        setError(body.error ?? "Action impossible");
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  if (invitations.length === 0) {
    return <EmptyState title="Aucune invitation" />;
  }

  return (
    <div className="hh-table-frame overflow-x-auto">
      {error ? <p role="alert" className="px-4 py-2 text-sm text-red-600">{error}</p> : null}
      <table className="hh-table">
        <thead>
          <tr>
            <th className="px-4 py-3">Organisation</th>
            <th className="px-4 py-3">Contact</th>
            <th className="px-4 py-3">Offre</th>
            <th className="px-4 py-3">Statut</th>
            <th className="px-4 py-3">Expiration</th>
            <th className="px-4 py-3">Activation</th>
            {canMutate ? <th className="px-4 py-3" /> : null}
          </tr>
        </thead>
        <tbody>
          {invitations.map((row) => (
            <tr key={row.id}>
              <td className="px-4 py-3 font-medium">{row.organizationName}</td>
              <td className="px-4 py-3">{row.contactEmail}</td>
              <td className="px-4 py-3">{packageNames[row.packageId] ?? row.packageId}</td>
              <td className="px-4 py-3">
                <StatusBadge tone={row.status === "accepted" ? "positive" : row.status === "pending" ? "pending" : "neutral"}>
                  {statusLabel(row.status)}
                </StatusBadge>
              </td>
              <td className="px-4 py-3">{new Date(row.expiresAtIso).toLocaleString("fr-FR")}</td>
              <td className="px-4 py-3">
                {row.usedAtIso ? new Date(row.usedAtIso).toLocaleString("fr-FR") : "—"}
              </td>
              {canMutate ? (
                <td className="px-4 py-3 text-right">
                  {row.status === "pending" ? (
                    <div className="flex justify-end gap-2">
                      <PendingButton pending={busyId === row.id} type="button" className="text-sm text-[#0063fe] hover:underline" onClick={() => void mutate(row.id, "resend")}>
                        Renvoyer
                      </PendingButton>
                      <PendingButton pending={busyId === row.id} type="button" className="text-sm text-red-600 hover:underline" onClick={() => void mutate(row.id, "revoke")}>
                        Révoquer
                      </PendingButton>
                    </div>
                  ) : null}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
