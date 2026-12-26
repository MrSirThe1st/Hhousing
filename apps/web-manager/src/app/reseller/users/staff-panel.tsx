"use client";

import { PendingButton } from "@/components/universal-loading-state";
import StatusBadge from "@/components/status-badge";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type {
  ResellerAdminAssignment,
  ResellerAdminInvitation,
  ResellerAdminPermissions
} from "@hhousing/domain";
import { DEFAULT_RESELLER_ADMIN_PERMISSIONS } from "@hhousing/domain";

const PERMISSION_LABELS: Array<{ key: keyof ResellerAdminPermissions; label: string }> = [
  { key: "commercial", label: "Gestion commerciale" },
  { key: "customers", label: "Administration clients" },
  { key: "packages", label: "Offres" },
  { key: "reports", label: "Rapports" },
  { key: "settings", label: "Paramètres" },
  { key: "admins", label: "Administrateurs" }
];

function PermissionChecks({
  value,
  allowed,
  disabled,
  onChange
}: {
  value: ResellerAdminPermissions;
  allowed: ResellerAdminPermissions;
  disabled?: boolean;
  onChange: (next: ResellerAdminPermissions) => void;
}): React.ReactElement {
  return (
    <div className="flex flex-wrap gap-3 text-xs">
      {PERMISSION_LABELS.map((item) => (
        <label key={item.key} className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={value[item.key]}
            disabled={disabled || !allowed[item.key]}
            onChange={(event) => onChange({ ...value, [item.key]: event.target.checked })}
          />
          {item.label}
        </label>
      ))}
    </div>
  );
}

export function ResellerStaffPanel({
  admins,
  invitations,
  actorUserId,
  actorIsPrincipal,
  actorPermissions
}: {
  admins: ResellerAdminAssignment[];
  invitations: ResellerAdminInvitation[];
  actorUserId: string;
  actorIsPrincipal: boolean;
  actorPermissions: ResellerAdminPermissions;
}): React.ReactElement {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [invitePermissions, setInvitePermissions] = useState<ResellerAdminPermissions>(
    DEFAULT_RESELLER_ADMIN_PERMISSIONS
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const allowed = actorIsPrincipal
    ? {
        commercial: true,
        customers: true,
        packages: true,
        reports: true,
        settings: true,
        admins: true
      }
    : actorPermissions;

  async function invite(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/reseller/admins", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, permissions: invitePermissions })
      });
      const body = (await response.json()) as {
        success: boolean;
        error?: string;
        data?: { activationLink: string; rawToken?: string };
      };
      if (!response.ok || !body.success) {
        setError(body.error ?? "Invitation impossible");
        return;
      }
      setLink(body.data?.rawToken ? body.data.activationLink : null);
      setEmail("");
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setPending(false);
    }
  }

  async function savePermissions(userId: string, permissions: ResellerAdminPermissions): Promise<void> {
    const response = await fetch(`/api/reseller/admins/${encodeURIComponent(userId)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(permissions)
    });
    const body = (await response.json()) as { success: boolean; error?: string };
    if (!body.success) {
      setError(body.error ?? "Mise à jour impossible");
      return;
    }
    router.refresh();
  }

  async function revoke(userId: string): Promise<void> {
    if (!window.confirm("Révoquer cet administrateur ?")) return;
    const response = await fetch(`/api/reseller/admins/${encodeURIComponent(userId)}`, {
      method: "DELETE"
    });
    const body = (await response.json()) as { success: boolean; error?: string };
    if (!body.success) {
      setError(body.error ?? "Révocation impossible");
      return;
    }
    router.refresh();
  }

  async function revokeInvitation(invitationId: string): Promise<void> {
    if (!window.confirm("Révoquer cette invitation administrateur ?")) return;
    const response = await fetch(
      `/api/reseller/admins/invitations/${encodeURIComponent(invitationId)}/revoke`,
      { method: "POST" }
    );
    const body = (await response.json()) as { success: boolean; error?: string };
    if (!body.success) {
      setError(body.error ?? "Révocation impossible");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <form onSubmit={(event) => void invite(event)} className="hh-card space-y-3">
        <div className="flex flex-wrap gap-3">
          <input
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="E-mail de l’administrateur"
            className="min-w-[240px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0d1526]"
          />
          <PendingButton pending={pending} type="submit" className="hh-btn hh-btn-primary">
            Inviter
          </PendingButton>
        </div>
        <PermissionChecks
          value={invitePermissions}
          allowed={allowed}
          onChange={setInvitePermissions}
        />
      </form>
      {link ? (
        <p className="break-all text-xs text-slate-500">
          L’e-mail n’a pas pu être envoyé. Lien d’activation : {link}
        </p>
      ) : null}
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}

      <div className="hh-table-frame overflow-x-auto">
        <table className="hh-table">
          <thead>
            <tr>
              <th className="px-4 py-3">Administrateur</th>
              <th className="px-4 py-3">Rôle</th>
              <th className="px-4 py-3">Permissions</th>
              <th className="px-4 py-3">Statut</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {admins.map((admin) => (
              <StaffRow
                key={admin.userId}
                admin={admin}
                allowed={allowed}
                canEdit={!admin.isPrincipal && admin.status === "active" && admin.userId !== actorUserId}
                onSave={savePermissions}
                onRevoke={revoke}
              />
            ))}
          </tbody>
        </table>
      </div>

      {invitations.filter((row) => row.status === "pending").length > 0 ? (
        <div className="hh-card">
          <h3 className="font-medium">Invitations en attente</h3>
          <ul className="mt-2 space-y-2 text-sm">
            {invitations.filter((row) => row.status === "pending").map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {row.contactEmail} · expire {new Date(row.expiresAtIso).toLocaleDateString("fr-FR")}
                </span>
                <button
                  type="button"
                  className="text-sm text-red-600 hover:underline"
                  onClick={() => void revokeInvitation(row.id)}
                >
                  Révoquer
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function StaffRow({
  admin,
  allowed,
  canEdit,
  onSave,
  onRevoke
}: {
  admin: ResellerAdminAssignment;
  allowed: ResellerAdminPermissions;
  canEdit: boolean;
  onSave: (userId: string, permissions: ResellerAdminPermissions) => Promise<void>;
  onRevoke: (userId: string) => Promise<void>;
}): React.ReactElement {
  const [permissions, setPermissions] = useState(admin.permissions);
  return (
    <tr>
      <td className="px-4 py-3">{admin.email ?? admin.userId}</td>
      <td className="px-4 py-3">{admin.isPrincipal ? "Principal" : "Administrateur"}</td>
      <td className="px-4 py-3">
        {canEdit ? (
          <div className="space-y-2">
            <PermissionChecks value={permissions} allowed={allowed} onChange={setPermissions} />
            <button
              type="button"
              className="text-sm text-[#0063fe] hover:underline"
              onClick={() => void onSave(admin.userId, permissions)}
            >
              Enregistrer
            </button>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            {PERMISSION_LABELS.filter((item) => admin.permissions[item.key]).map((item) => item.label).join(", ")}
          </p>
        )}
      </td>
      <td className="px-4 py-3">
        <StatusBadge tone={admin.status === "active" ? "positive" : "neutral"}>
          {admin.status === "active" ? "Actif" : "Inactif"}
        </StatusBadge>
      </td>
      <td className="px-4 py-3 text-right">
        {canEdit ? (
          <button type="button" className="text-sm text-red-600 hover:underline" onClick={() => void onRevoke(admin.userId)}>
            Révoquer
          </button>
        ) : null}
      </td>
    </tr>
  );
}
