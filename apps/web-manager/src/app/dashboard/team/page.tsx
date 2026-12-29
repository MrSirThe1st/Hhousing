import { redirect } from "next/navigation";
import { Permission, type TeamFunction } from "@hhousing/api-contracts";
import type { OrganizationMembership, TeamMemberInvitation } from "@hhousing/domain";
import { listOrganizationMembers, listTeamMemberInvitations } from "../../../api";
import { createAuthRepo, createRepositoryFromEnv, createTeamFunctionsRepo } from "../../api/shared";
import { requireDashboardSectionAccess } from "../../../lib/dashboard-access";
import TeamManagementPanel from "../../../components/team-management-panel";
import PrincipalTransferForm from "../../../components/principal-transfer-form";

type TeamDashboardMember = OrganizationMembership & {
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
  functions: TeamFunction[];
};

type SupabaseAdminUser = {
  id: string;
  email?: string | null;
  user_metadata?: unknown;
};

type MemberIdentity = {
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
};

function isHigherPriorityMembership(
  current: TeamDashboardMember,
  candidate: TeamDashboardMember
): boolean {
  return new Date(candidate.createdAtIso).getTime() < new Date(current.createdAtIso).getTime();
}

function mergeMemberFunctions(
  left: TeamFunction[],
  right: TeamFunction[]
): TeamFunction[] {
  const byCode = new Map<string, TeamFunction>();

  for (const functionItem of [...left, ...right]) {
    if (!byCode.has(functionItem.functionCode)) {
      byCode.set(functionItem.functionCode, functionItem);
    }
  }

  return Array.from(byCode.values());
}

function dedupeMembersByUser(members: TeamDashboardMember[]): TeamDashboardMember[] {
  const byUserId = new Map<string, TeamDashboardMember>();

  for (const member of members) {
    const current = byUserId.get(member.userId);
    if (!current) {
      byUserId.set(member.userId, member);
      continue;
    }

    const primary = isHigherPriorityMembership(current, member) ? member : current;
    const secondary = primary.id === current.id ? member : current;

    byUserId.set(primary.userId, {
      ...primary,
      functions: mergeMemberFunctions(primary.functions, secondary.functions)
    });
  }

  return Array.from(byUserId.values()).sort(
    (left, right) => new Date(left.createdAtIso).getTime() - new Date(right.createdAtIso).getTime()
  );
}

function memberHasPermission(functions: TeamFunction[], permission: Permission): boolean {
  return functions.some(
    (teamFunction) =>
      teamFunction.permissions.includes("*") || teamFunction.permissions.includes(permission)
  );
}

function readUserMetadataName(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") {
    return null;
  }

  const maybeFullName = "full_name" in metadata ? metadata.full_name : undefined;
  if (typeof maybeFullName === "string" && maybeFullName.trim().length > 0) {
    return maybeFullName.trim();
  }

  const maybeName = "name" in metadata ? metadata.name : undefined;
  if (typeof maybeName === "string" && maybeName.trim().length > 0) {
    return maybeName.trim();
  }

  return null;
}

function buildFallbackName(email: string | null, role: OrganizationMembership["role"]): string {
  if (email) {
    const [localPart] = email.split("@");
    if (localPart && localPart.trim().length > 0) {
      return localPart;
    }
  }

  return role === "operator" ? "Compte principal" : "Membre d'equipe";
}

async function listMemberIdentities(userIds: string[]): Promise<Map<string, MemberIdentity>> {
  const supabaseAdminUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseAdminUrl || !supabaseServiceRoleKey || userIds.length === 0) {
    return new Map();
  }

  const ids = new Set(userIds);
  const matches: SupabaseAdminUser[] = [];
  for (let page = 1; ids.size; page++) {
    const response = await fetch(`${supabaseAdminUrl}/auth/v1/admin/users?page=${page}&per_page=100`, {
      headers: { apikey: supabaseServiceRoleKey, Authorization: `Bearer ${supabaseServiceRoleKey}` },
      cache: "no-store"
    });
    if (!response.ok) break;
    const { users = [] } = (await response.json()) as { users?: SupabaseAdminUser[] };
    for (const user of users) {
      if (ids.delete(user.id)) matches.push(user);
    }
    if (users.length < 100) break;
  }

  return new Map(
    matches
      .map((user) => {
        const email = typeof user.email === "string" && user.email.trim().length > 0
          ? user.email.trim()
          : null;

        const meta = user.user_metadata;
        const avatarUrl =
          meta && typeof meta === "object" && "avatar_url" in meta && typeof (meta as Record<string, unknown>).avatar_url === "string"
            ? ((meta as Record<string, unknown>).avatar_url as string)
            : null;

        return [
          user.id,
          {
            displayName: readUserMetadataName(user.user_metadata) ?? buildFallbackName(email, "operator"),
            email,
            avatarUrl
          }
        ] satisfies [string, MemberIdentity];
      })
  );
}

export default async function TeamPage(): Promise<React.ReactElement> {
  const { session } = await requireDashboardSectionAccess("organization");

  const authRepository = createAuthRepo();
  const teamFunctionsRepository = createTeamFunctionsRepo();

  const [membersResult, invitationsResult] = await Promise.all([
    listOrganizationMembers(
      {
        session,
        organizationId: session.organizationId
      },
      {
        repository: authRepository
      }
    ),
    listTeamMemberInvitations(
      {
        session,
        organizationId: session.organizationId
      },
      {
        repository: authRepository
      }
    )
  ]);

  const memberships: OrganizationMembership[] = membersResult.body.success
    ? membersResult.body.data.memberships
    : [];
  const invitations: TeamMemberInvitation[] = invitationsResult.body.success
    ? invitationsResult.body.data.invitations.filter(
        (invitation) => invitation.usedAtIso === null && invitation.revokedAtIso === null
      )
    : [];
  const memberIdentities = await listMemberIdentities(memberships.map((membership) => membership.userId));

  let memberFunctionsById = new Map<string, TeamFunction[]>();
  let availableFunctions: TeamFunction[] = [];

  try {
    await teamFunctionsRepository.ensureDefaultFunctionsForOrganization(session.organizationId);

    const [membersWithFunctions, functions] = await Promise.all([
      teamFunctionsRepository.listOrganizationMembersWithFunctions(session.organizationId),
      teamFunctionsRepository.listFunctionsByOrganization(session.organizationId)
    ]);

    memberFunctionsById = new Map(
      membersWithFunctions.map((member) => [member.memberId, member.functions])
    );
    availableFunctions = functions;
  } catch (error) {
    const maybeCode =
      error instanceof Error ? (error as Error & { code?: string }).code : undefined;
    if (maybeCode !== "42P01") {
      throw error;
    }
  }

  const members = dedupeMembersByUser(memberships.map((membership) => ({
    ...membership,
    displayName:
      membership.teamFullName ?? memberIdentities.get(membership.userId)?.displayName ??
      buildFallbackName(memberIdentities.get(membership.userId)?.email ?? null, membership.role),
    email: memberIdentities.get(membership.userId)?.email ?? null,
    avatarUrl: memberIdentities.get(membership.userId)?.avatarUrl ?? null,
    functions: memberFunctionsById.get(membership.id) ?? []
  }))); 
  const organizationResult = createRepositoryFromEnv();
  const organization = organizationResult.success
    ? await organizationResult.data.getOrganizationById(session.organizationId)
    : null;
  const principalUserId = organization?.principalUserId ?? null;
  const accountOwner = members.find((membership) => membership.userId === principalUserId) ?? null;
  const currentMember = members.find((membership) => membership.userId === session.userId) ?? null;
  const canManageTeam =
    session.role === "operator" &&
    (principalUserId === session.userId ||
      (currentMember !== null && memberHasPermission(currentMember.functions, Permission.MANAGE_TEAM)));
  const canAssignAdmin =
    currentMember !== null &&
    (principalUserId === session.userId ||
      memberHasPermission(currentMember.functions, Permission.MANAGE_ORG));

  return (
    <div id="team-container" className="workspace-page">
      <TeamManagementPanel
        members={members}
        invitations={invitations}
        availableFunctions={availableFunctions}
        accountOwner={accountOwner}
        currentMember={currentMember}
        currentUserId={session.userId}
        canAssignAdmin={canAssignAdmin}
        inviteAuthority={canManageTeam}
        canManageTeam={canManageTeam}
      />
      {principalUserId === session.userId ? (
        <PrincipalTransferForm
          members={members
            .filter((member) => member.userId !== session.userId && member.role === "operator")
            .map((member) => ({ userId: member.userId, displayName: member.displayName }))}
        />
      ) : null}
    </div>
  );
}
