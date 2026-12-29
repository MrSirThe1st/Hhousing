"use client";

import { PendingButton } from "@/components/universal-loading-state";
import StatusBadge from "@/components/status-badge";
import UiIcon from "@/components/ui-icon";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { canDelegateTeamFunction, TeamFunctionCode, type TeamFunction } from "@hhousing/api-contracts";
import type { OrganizationMembership, TeamMemberInvitation } from "@hhousing/domain";
import { deleteWithAuth, patchWithAuth, postWithAuth } from "../lib/api-client";
import ActionToast from "./action-toast";

type TeamDashboardMember = OrganizationMembership & {
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
  functions: TeamFunction[];
};

type TeamTab = "roles";

type TeamManagementPanelProps = {
  members: TeamDashboardMember[];
  invitations: TeamMemberInvitation[];
  availableFunctions: TeamFunction[];
  accountOwner: TeamDashboardMember | null;
  currentMember: TeamDashboardMember | null;
  currentUserId: string;
  canAssignAdmin: boolean;
  inviteAuthority: boolean;
  canManageTeam: boolean;
};

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function formatStatus(value: OrganizationMembership["status"]): string {
  if (value === "active") {
    return "Actif";
  }

  if (value === "inactive") {
    return "Inactif";
  }

  return "Invite";
}

function countPermissions(teamFunction: TeamFunction): number {
  if (teamFunction.permissions.includes("*")) {
    return 19;
  }

  return teamFunction.permissions.length;
}

function isAdminFunction(teamFunction: TeamFunction): boolean {
  return teamFunction.functionCode === TeamFunctionCode.ADMIN;
}

function getMemberSubtitle(member: TeamDashboardMember): string {
  if (member.email && member.email !== member.displayName) {
    return member.email;
  }

  return `Ajoute le ${formatDate(member.createdAtIso)}`;
}

function MemberAvatar({ member, size = "sm" }: { member: TeamDashboardMember; size?: "sm" | "md" }): React.ReactElement {
  const dim = size === "md" ? "h-10 w-10 text-sm" : "h-8 w-8 text-xs";
  const bgColor = member.role === "operator" ? "bg-[#0063fe]" : "bg-slate-600";

  if (member.avatarUrl) {
    return (
      <img
        src={member.avatarUrl}
        alt={member.displayName}
        className={`${dim} shrink-0 rounded-full object-cover`}
      />
    );
  }

  return (
    <div className={`${dim} flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${bgColor}`}>
      {getMemberInitials(member.displayName)}
    </div>
  );
}

function getMemberInitials(name: string): string {
  const parts = name
    .split(" ")
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .slice(0, 2);

  if (parts.length === 0) {
    return "MM";
  }

  return parts.map((item) => item[0]?.toUpperCase() ?? "").join("");
}

function getRoleSummary(teamFunction: TeamFunction): string {
  if (teamFunction.functionCode === TeamFunctionCode.LEASING_AGENT) {
    return "Locations: biens, annonces, locataires et contrats.";
  }

  if (teamFunction.functionCode === TeamFunctionCode.ACCOUNTANT) {
    return "Finances: paiements, factures, revenus, depenses et rapports.";
  }

  if (teamFunction.functionCode === TeamFunctionCode.MAINTENANCE_MANAGER) {
    return "Services: maintenance, documents et suivi des interventions.";
  }

  if (teamFunction.functionCode === TeamFunctionCode.ADMIN) {
    return "Acces complet sur l'espace manager.";
  }

  return teamFunction.description ?? `${countPermissions(teamFunction)} permissions associees.`;
}

function getFunctionLabel(teamFunction: TeamFunction): string {
  if (teamFunction.functionCode === TeamFunctionCode.LEASING_AGENT) {
    return "Gestionnaire locatif";
  }

  if (teamFunction.functionCode === TeamFunctionCode.ACCOUNTANT) {
    return "Comptable";
  }

  if (teamFunction.functionCode === TeamFunctionCode.MAINTENANCE_MANAGER) {
    return "Responsable maintenance";
  }

  if (teamFunction.functionCode === TeamFunctionCode.ADMIN) {
    return "Administrateur";
  }

  return teamFunction.displayName;
}

function getPrimaryRoleLabel(member: TeamDashboardMember): string {
  if (member.functions.some((teamFunction) => isAdminFunction(teamFunction))) {
    return "Administrateur";
  }

  return member.functions[0] ? getFunctionLabel(member.functions[0]) : "Aucune fonction";
}

function matchesMemberSearch(member: TeamDashboardMember, searchTerm: string): boolean {
  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  if (normalizedSearchTerm.length === 0) {
    return true;
  }

  return [
    member.displayName,
    member.email ?? "",
    member.teamPhone ?? "",
    member.role,
    ...member.functions.map((teamFunction) => teamFunction.displayName)
  ].some((value) => value.toLowerCase().includes(normalizedSearchTerm));
}

function matchesInvitationSearch(invitation: TeamMemberInvitation, searchTerm: string): boolean {
  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  if (normalizedSearchTerm.length === 0) {
    return true;
  }

  return [invitation.email, invitation.fullName, invitation.phone].some(value => value?.toLowerCase().includes(normalizedSearchTerm));
}

function createFunctionDrafts(members: TeamDashboardMember[]): Record<string, string[]> {
  return members.reduce<Record<string, string[]>>((accumulator, member) => {
    accumulator[member.id] = member.functions.map((teamFunction) => teamFunction.functionCode);
    return accumulator;
  }, {});
}

export default function TeamManagementPanel({
  members,
  invitations,
  availableFunctions,
  accountOwner,
  currentMember,
  currentUserId,
  canAssignAdmin,
  inviteAuthority,
  canManageTeam
}: TeamManagementPanelProps): React.ReactElement {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TeamTab>("roles");
  const [searchTerm, setSearchTerm] = useState("");
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteCodes, setInviteCodes] = useState<string[]>([]);
  const held = currentMember?.functions.flatMap(item => item.permissions) ?? [];
  const assignable = availableFunctions.filter(item =>
    canDelegateTeamFunction(accountOwner?.userId === currentUserId, held, item)
  );
  const [busyInvite, setBusyInvite] = useState(false);
  const [busyInvitationId, setBusyInvitationId] = useState<string | null>(null);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [configuringMemberId, setConfiguringMemberId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [functionDrafts, setFunctionDrafts] = useState<Record<string, string[]>>(() =>
    createFunctionDrafts(members)
  );

  useEffect(() => {
    setFunctionDrafts(createFunctionDrafts(members));
  }, [members]);

  const adminFunctionCount = availableFunctions.filter((teamFunction) => isAdminFunction(teamFunction)).length;
  const filteredMembers = members.filter((member) => matchesMemberSearch(member, searchTerm));
  const filteredInvitations = invitations.filter((invitation) =>
    matchesInvitationSearch(invitation, searchTerm)
  );
  const assignableMembers = filteredMembers.filter(
    (member) => member.userId !== accountOwner?.userId && member.userId !== currentUserId
  );
  const configuringMember = configuringMemberId
    ? assignableMembers.find((member) => member.id === configuringMemberId) ?? null
    : null;

  async function handleInvite(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!inviteAuthority) {
      setError("Seul le proprietaire du compte ou un admin peut envoyer des invitations.");
      return;
    }

    setBusyInvite(true);
    setMessage(null);
    setError(null);

    try {
      const result = await postWithAuth<{ invitationId: string }>("/api/organizations/members", {
        email: inviteEmail.trim(),
        fullName: inviteName.trim(),
        phone: invitePhone.trim(),
        functionCodes: inviteCodes
      });

      if (!result.success) {
        setError(result.error);
        setBusyInvite(false);
        return;
      }

      setMessage(`Invitation envoyée à ${inviteEmail.trim()}.`);
      setInviteEmail("");
      setInviteName("");
      setInvitePhone("");
      setInviteCodes([]);
      setInviteModalOpen(false);
      setBusyInvite(false);
      router.refresh();
    } catch {
      setError("Erreur lors de l'invitation");
      setBusyInvite(false);
    }
  }

  async function handleResend(invitationId: string): Promise<void> {
    setBusyInvitationId(invitationId);
    setMessage(null);
    setError(null);

    try {
      const result = await postWithAuth<{ invitationId: string }>(
        `/api/organizations/invitations/${invitationId}`,
        {}
      );

      if (!result.success) {
        setError(result.error);
        setBusyInvitationId(null);
        return;
      }

      setMessage("Invitation renvoyée.");
      setBusyInvitationId(null);
      router.refresh();
    } catch {
      setError("Erreur lors du renvoi de l'invitation");
      setBusyInvitationId(null);
    }
  }

  async function handleRevoke(invitationId: string): Promise<void> {
    setBusyInvitationId(invitationId);
    setMessage(null);
    setError(null);

    try {
      const result = await deleteWithAuth<{ invitationId: string }>(
        `/api/organizations/invitations/${invitationId}`
      );

      if (!result.success) {
        setError(result.error);
        setBusyInvitationId(null);
        return;
      }

      setMessage("Invitation annulée.");
      setBusyInvitationId(null);
      router.refresh();
    } catch {
      setError("Erreur lors de l'annulation de l'invitation");
      setBusyInvitationId(null);
    }
  }

  function handleToggleFunction(memberId: string, functionCode: string): void {
    setFunctionDrafts((currentDrafts) => {
      const nextDraft = currentDrafts[memberId] ?? [];
      const hasFunction = nextDraft.includes(functionCode);

      return {
        ...currentDrafts,
        [memberId]: hasFunction
          ? nextDraft.filter((item) => item !== functionCode)
          : [...nextDraft, functionCode]
      };
    });
  }

  async function handleSaveFunctions(memberId: string): Promise<void> {
    setBusyMemberId(memberId);
    setMessage(null);
    setError(null);

    try {
      const result = await patchWithAuth<{ functions: TeamFunction[] }>(
        `/api/organizations/members/${memberId}/functions`,
        {
          functions: functionDrafts[memberId] ?? []
        }
      );

      if (!result.success) {
        setError(result.error);
        setBusyMemberId(null);
        return;
      }

      setMessage("Rôles applicatifs mis à jour.");
      setConfiguringMemberId(null);
      setBusyMemberId(null);
      router.refresh();
    } catch {
      setError("Erreur lors de la mise a jour des roles applicatifs");
      setBusyMemberId(null);
    }
  }

  if (!canManageTeam) {
    return (
      <div className="space-y-6">
        <div className="border-b border-slate-200 pb-4">
          <h1 className="text-2xl font-semibold text-slate-900">Equipe</h1>
          <p className="mt-1 text-sm text-slate-600">Vos informations et la structure de votre equipe.</p>
        </div>

        <div className="hh-table-frame overflow-x-auto">
          <table className="hh-table">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Nom</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Statut</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Contact</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredMembers.map((member) => (
                <tr key={member.id} className={member.userId === currentUserId ? "bg-blue-50/40" : "hover:bg-slate-50"}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <MemberAvatar member={member} />
                      <div>
                        <p className="font-medium text-slate-900">{member.displayName}</p>
                        {member.userId === currentUserId ? (
                          <p className="text-xs text-slate-500">(vous)</p>
                        ) : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={member.status === "active" ? "positive" : member.status === "inactive" ? "neutral" : "pending"}>{formatStatus(member.status)}</StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{member.email || "—"}{member.teamPhone && <div>{member.teamPhone}</div>}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {accountOwner?.userId === member.userId ? (
                        <span className="rounded-md bg-[#0063fe]/10 px-2 py-0.5 text-xs font-medium text-[#0063fe]">
                          Administrator
                        </span>
                      ) : member.functions.length > 0 ? member.functions.map((teamFunction) => (
                        <span key={teamFunction.id} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {getFunctionLabel(teamFunction)}
                        </span>
                      )) : (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                          No role assigned
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ActionToast
        message={message}
        tone="success"
        onDismiss={() => setMessage(null)}
      />
      <ActionToast
        message={error}
        tone="error"
        onDismiss={() => setError(null)}
      />
      <div className="workspace-heading border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Gestion d'equipe</h1>
          <p className="mt-1 text-sm text-slate-600">Inviter, attribuer les roles et suivre l'acces des membres</p>
        </div>
        <button
          type="button"
          onClick={() => setInviteModalOpen(true)}
          disabled={!inviteAuthority}
          className="hh-btn hh-btn-primary"
        >
          <UiIcon name="plus" /> Inviter un membre
        </button>
      </div>

      <div className="flex items-center gap-8 border-b border-slate-200 pb-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Membres</p>
          <p className="text-xl font-semibold text-slate-900">{members.length}</p>
        </div>
        <div className="h-6 w-px bg-slate-200" />
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">En attente</p>
          <p className="text-xl font-semibold text-slate-900">{invitations.length}</p>
        </div>
        <div className="h-6 w-px bg-slate-200" />
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Roles admin</p>
          <p className="text-xl font-semibold text-slate-900">{adminFunctionCount}</p>
        </div>
      </div>

      <div className="min-w-0">
        <div className="hh-tabs">
          {[
            { id: "roles" as const, label: "Rôles et permissions" }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-pressed={activeTab === tab.id}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative block w-full max-w-xs">
            <input
              type="search" aria-label="Rechercher"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
              placeholder="Rechercher..."
            />
          </label>
        </div>

        {message ? (
          <p className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</p>
        ) : null}
        {error ? (
          <p className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>
        ) : null}

        {activeTab === "roles" ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-900">Comment ca fonctionne</h2>
              <p className="mt-1 text-sm text-slate-600">
                Le compte principal dispose de tous les accès. Choisissez les fonctions lors de l’invitation et ajustez-les ensuite depuis la fiche du membre.
              </p>
            </div>

            {accountOwner ? (
              <div className="rounded-lg border border-slate-200 bg-white">
                <div className="flex flex-col gap-4 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <MemberAvatar member={accountOwner} size="md" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-base font-semibold text-slate-900">{accountOwner.displayName}</p>
                        {accountOwner.userId === currentUserId ? (
                          <span className="text-xs font-medium text-slate-600">(vous)</span>
                        ) : null}
                      </div>
                      <p className="truncate text-sm text-slate-500">{getMemberSubtitle(accountOwner)}</p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 lg:items-end">
                    <span className="text-sm font-semibold text-[#0063fe]">Administrator</span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                      Compte principal
                    </span>
                  </div>
                </div>
              </div>
            ) : null}

            {assignableMembers.length === 0 ? (
              <div className="flex min-h-60 flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-200 bg-white px-6 py-12 text-center">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                </div>
                <p className="text-base font-semibold text-slate-900">No members to configure</p>
                <p className="mt-2 max-w-lg text-sm text-slate-600">
                  Invitez un membre et choisissez ses fonctions.
                </p>
              </div>
            ) : (
              <div className="hh-table-frame overflow-x-auto">
                <table className="hh-table">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Nom</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Statut</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Contact</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Role</th>
                      {canManageTeam ? (
                        <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">Actions</th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {assignableMembers.map((member) => (
                      <tr key={member.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <MemberAvatar member={member} />
                            <div>
                              <p className="font-medium text-slate-900">{member.displayName}</p>
                              {member.userId === currentUserId ? (
                                <p className="text-xs text-slate-500">(vous)</p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          <StatusBadge tone={member.status === "active" ? "positive" : member.status === "inactive" ? "neutral" : "pending"}>{formatStatus(member.status)}</StatusBadge>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{member.email || "—"}{member.teamPhone && <div>{member.teamPhone}</div>}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${member.functions.some(isAdminFunction) ? "bg-[#0063fe]/10 text-[#0063fe]" : "bg-slate-100 text-slate-700"}`}>
                              {getPrimaryRoleLabel(member)}
                            </span>
                            {member.functions.length > 1
                              ? member.functions.filter(item => item !== (member.functions.find(isAdminFunction) ?? member.functions[0])).map((teamFunction) => (
                                  <span key={teamFunction.id} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                                    {getFunctionLabel(teamFunction)}
                                  </span>
                                ))
                              : null}
                          </div>
                        </td>
                        {canManageTeam ? (
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setConfiguringMemberId(member.id);
                                setMessage(null);
                                setError(null);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#0063fe] px-3 py-1.5 text-xs font-semibold text-[#0063fe] transition hover:bg-[#0063fe]/5"
                            >
                              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              </svg>
                              Configurer
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {filteredInvitations.length > 0 ? (
              <div className="rounded-lg border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-4 py-3">
                  <h2 className="text-base font-semibold text-slate-900">Invitations en attente</h2>
                </div>
                <div className="divide-y divide-slate-200">
                  {filteredInvitations.map((invitation) => {
                    const invitationBusy = busyInvitationId === invitation.id;

                    return (
                      <div key={invitation.id} className="flex flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{invitation.fullName || invitation.email}</p>
                          {invitation.fullName && <p className="text-sm text-slate-600">{invitation.email} · {invitation.phone}</p>}
                          <p className="text-xs text-slate-600">{availableFunctions
                            .filter(item => invitation.functionCodes?.includes(item.functionCode))
                            .map(getFunctionLabel).join(" · ")}</p>
                          <p className="mt-0.5 text-xs text-slate-500">Expire le {formatDate(invitation.expiresAtIso)}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 ring-1 ring-amber-100">
                            En attente
                          </span>
                          {inviteAuthority ? (
                            <>
                              <PendingButton pending={invitationBusy} shared
                                type="button"
                                onClick={() => handleResend(invitation.id)}
                                disabled={invitationBusy}
                                className="hh-btn hh-btn-outline hh-btn-sm"
                              >
                                Renvoyer
                              </PendingButton>
                              <PendingButton pending={invitationBusy} shared
                                type="button"
                                onClick={() => handleRevoke(invitation.id)}
                                disabled={invitationBusy}
                                className="hh-btn hh-btn-outline hh-btn-sm hh-btn-destructive"
                              >
                                Annuler
                              </PendingButton>
                            </>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {inviteModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setInviteModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Inviter un nouveau membre"
        >
          <div
            className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Inviter un nouveau membre</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Les fonctions choisies prendront effet dès l’acceptation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                className="hh-btn hh-btn-ghost hh-btn-muted hh-btn-icon"
                aria-label="Fermer" title="Fermer"
              >
                <UiIcon name="x" />
              </button>
            </div>

            <form onSubmit={handleInvite} className="space-y-5 px-6 py-5">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="block text-sm font-medium text-slate-700">
                  Nom complet
                  <input required maxLength={120} value={inviteName} autoComplete="off"
                    onChange={event => setInviteName(event.target.value)} disabled={busyInvite}
                    className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15" />
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  Téléphone
                  <input required type="tel" value={invitePhone} maxLength={32} placeholder="+243 …"
                    onChange={event => setInvitePhone(event.target.value)} disabled={busyInvite}
                    className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15" />
                </label>
                <label className="block md:col-span-2">
                  <span className="text-sm font-semibold text-slate-700">Email *</span>
                  <input
                    value={inviteEmail}
                    onChange={(event) => setInviteEmail(event.target.value)}
                    className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#0063fe] focus:ring-2 focus:ring-[#0063fe]/15"
                    type="email"
                    placeholder="membre@entreprise.com"
                    required
                    disabled={busyInvite || !inviteAuthority}
                  />
                </label>
              </div>
              <fieldset disabled={busyInvite} className="space-y-2">
                <legend className="mb-2 text-sm font-semibold text-slate-900">Fonctions · au moins une</legend>
                {assignable.map(item => (
                  <label key={item.id} className="flex cursor-pointer gap-3 rounded-lg border border-slate-200 px-3 py-2 hover:border-blue-400">
                    <input type="checkbox" checked={inviteCodes.includes(item.functionCode)}
                      onChange={() => setInviteCodes(previous => previous.includes(item.functionCode)
                        ? previous.filter(code => code !== item.functionCode) : [...previous, item.functionCode])} />
                    <span className="text-sm font-medium text-slate-900">{getFunctionLabel(item)}
                      <span className="block text-xs font-normal text-slate-600">{getRoleSummary(item)}</span>
                    </span>
                  </label>
                ))}
                {!assignable.length && <p>Aucune fonction autorisée. Contactez le responsable du compte.</p>}
              </fieldset>
              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setInviteModalOpen(false)}
                  className="hh-btn hh-btn-outline"
                >
                  Annuler
                </button>
                <PendingButton pending={busyInvite}
                  type="submit"
                  disabled={!inviteAuthority || busyInvite || !inviteEmail.trim() || !inviteName.trim() || !invitePhone.trim() || !inviteCodes.length}
                  className="hh-btn hh-btn-primary"
                >
                  Envoyer l'invitation
                </PendingButton>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {configuringMember ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setConfiguringMemberId(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Configurer les roles du membre"
        >
          <div
            className="w-full max-w-4xl overflow-hidden rounded-xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Configurer les roles</h2>
                <p className="mt-1 text-sm text-slate-600">{configuringMember.displayName} - {getMemberSubtitle(configuringMember)}</p>
              </div>
              <button
                type="button"
                onClick={() => setConfiguringMemberId(null)}
                className="hh-btn hh-btn-ghost hh-btn-muted hh-btn-icon"
                aria-label="Fermer" title="Fermer"
              >
                <UiIcon name="x" />
              </button>
            </div>

            <div className="space-y-4 bg-slate-50 px-6 py-5">
              <div className="grid gap-2 md:grid-cols-2">
                {availableFunctions.map((teamFunction) => {
                  const disabled = busyMemberId === configuringMember.id || !assignable.includes(teamFunction);
                  const selectedFunctions = functionDrafts[configuringMember.id] ?? [];

                  return (
                    <label
                      key={teamFunction.id}
                      className={`flex gap-3 rounded-lg border px-3 py-2.5 ${disabled ? "border-slate-200 bg-slate-100 text-slate-400" : "border-slate-200 bg-white text-slate-700 cursor-pointer hover:border-slate-300"}`}
                    >
                      <input
                        type="checkbox"
                        checked={selectedFunctions.includes(teamFunction.functionCode)}
                        onChange={() => handleToggleFunction(configuringMember.id, teamFunction.functionCode)}
                        disabled={disabled}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0063fe] focus:ring-[#0063fe]"
                      />
                      <span className="flex-1">
                        <span className="block text-sm font-semibold text-slate-900">{getFunctionLabel(teamFunction)}</span>
                        <span className="mt-0.5 block text-xs text-slate-500">{getRoleSummary(teamFunction)}</span>
                        {isAdminFunction(teamFunction) && !canAssignAdmin ? (
                          <span className="mt-1 block text-xs text-amber-600">Compte principal ou admin organisation requis</span>
                        ) : null}
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setConfiguringMemberId(null)}
                  className="hh-btn hh-btn-outline"
                >
                  Annuler
                </button>
                <PendingButton pending={busyMemberId === configuringMember.id}
                  type="button"
                  onClick={() => handleSaveFunctions(configuringMember.id)}
                  disabled={busyMemberId === configuringMember.id}
                  className="hh-btn hh-btn-primary"
                >
                  Enregistrer
                </PendingButton>
              </div>
            </div>
          </div>
        </div>
      ) : null}

    </div>
  );
}
