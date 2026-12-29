import { randomUUID } from "node:crypto";
import { Permission, canDelegateTeamFunction, type TeamFunctionCode } from "@hhousing/api-contracts";
import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { getSharedPool } from "../pg-pool";
import type { DatabaseEnvSource } from "../database/database-env";
import { readDatabaseEnv } from "../database/database-env";
import type {
  AuthRepository,
  CreateOrganizationMembershipRecordInput,
  CreateTeamMemberInvitationRecordInput,
  CreateOperatorAccountRecordInput,
  CreateOperatorAccountRecordOutput,
  TeamMemberInvitationPreviewRecord
} from "./auth-record.types";
import type { MembershipStatus, Organization, OrganizationMembership, TeamMemberInvitation, TeamMemberInvitationRole, UserRole } from "@hhousing/domain";

interface OrganizationRow extends QueryResultRow {
  id: string;
  name: string;
  logo_url: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_whatsapp: string | null;
  website_url: string | null;
  address: string | null;
  email_signature: string | null;
  status: "active" | "suspended";
  created_at: Date | string;
  registration_number: string | null;
  vat_number: string | null;
  capital: string | null;
  country: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  platform_experience: "entreprise" | "individual";
  brand_id?: string | null;
  reseller_id?: string | null;
  principal_user_id?: string | null;
  org_kind?: string | null;
  verification_status?: string | null;
}

interface OrganizationMembershipRow extends QueryResultRow {
  team_full_name?: string | null;
  team_phone?: string | null;
  id: string;
  user_id: string;
  organization_id: string;
  organization_name: string;
  role: UserRole;
  status: MembershipStatus;
  can_own_properties: boolean;
  created_at: Date | string;
}

interface TeamMemberInvitationRow extends QueryResultRow {
  id: string;
  organization_id: string;
  organization_name: string;
  full_name: string | null;
  phone: string | null;
  function_codes: string[];
  email: string;
  role: TeamMemberInvitationRole;
  can_own_properties: boolean;
  expires_at: Date | string;
  used_at: Date | string | null;
  revoked_at: Date | string | null;
  created_at: Date | string;
}

interface TeamMemberInvitationPreviewRow extends QueryResultRow {
  invitation_id: string;
  organization_id: string;
  organization_name: string;
  full_name: string | null;
  phone: string | null;
  function_codes: string[];
  email: string;
  role: TeamMemberInvitationRole;
  can_own_properties: boolean;
  expires_at: Date | string;
}

const poolCache = new Map<string, Pool>();

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function mapOrganization(row: OrganizationRow): Organization {
  return {
    id: row.id,
    name: row.name,
    platformExperience: row.platform_experience ?? "entreprise",
    logoUrl: row.logo_url,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    contactWhatsapp: row.contact_whatsapp,
    websiteUrl: row.website_url,
    address: row.address,
    emailSignature: row.email_signature,
    status: row.status,
    createdAtIso: toIso(row.created_at),
    registrationNumber: row.registration_number,
    vatNumber: row.vat_number,
    capital: row.capital,
    country: row.country,
    city: row.city,
    state: row.state,
    zipCode: row.zip_code,
    brandId: row.brand_id ?? undefined,
    resellerId: row.reseller_id ?? null,
    principalUserId: row.principal_user_id ?? null,
    orgKind: (row.org_kind as Organization["orgKind"]) ?? "customer",
    verificationStatus: row.verification_status === "verified" ? "verified" : "unverified"
  };
}

function mapMembership(row: OrganizationMembershipRow): OrganizationMembership {
  return {
    id: row.id,
    userId: row.user_id,
    teamFullName: row.team_full_name,
    teamPhone: row.team_phone,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    role: row.role,
    status: row.status,
    capabilities: {
      canOwnProperties: row.can_own_properties
    },
    createdAtIso: toIso(row.created_at)
  };
}

function mapTeamMemberInvitation(row: TeamMemberInvitationRow): TeamMemberInvitation {
  return {
    id: row.id,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    canOwnProperties: row.can_own_properties,
    expiresAtIso: toIso(row.expires_at),
    phone: row.phone,
    functionCodes: row.function_codes,
    usedAtIso: row.used_at ? toIso(row.used_at) : null,
    revokedAtIso: row.revoked_at ? toIso(row.revoked_at) : null,
    createdAtIso: toIso(row.created_at)
  };
}

function mapTeamMemberInvitationPreview(row: TeamMemberInvitationPreviewRow): TeamMemberInvitationPreviewRecord {
  return {
    invitationId: row.invitation_id,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    canOwnProperties: row.can_own_properties,
    expiresAtIso: toIso(row.expires_at)
  };
}


async function createMembership(
  client: PoolClient,
  input: CreateOperatorAccountRecordInput
): Promise<OrganizationMembership> {
  const membershipResult = await client.query<OrganizationMembershipRow>(
    `insert into organization_memberships (
      id,
      organization_id,
      user_id,
      role,
      status,
      can_own_properties
    ) values ($1, $2, $3, $4, 'active', $5)
    returning
      id,
      user_id,
      organization_id,
      role,
      status,
      can_own_properties,
      created_at,
      '' as organization_name`,
    [
      input.membershipId,
      input.organizationId,
      input.userId,
      input.role,
      input.canOwnProperties
    ]
  );

  return mapMembership({
    ...membershipResult.rows[0],
    organization_name: input.organizationName
  });
}

export function createPostgresAuthRepository(pool: Pool): AuthRepository {
  return {
    async listMembershipsByUserId(userId: string): Promise<OrganizationMembership[]> {
      const result = await pool.query<OrganizationMembershipRow>(
        `select
           membership.id,
           membership.user_id,
           membership.organization_id,
           organization.name as organization_name,
           membership.role,
           membership.status,
           membership.team_full_name, membership.team_phone,
           membership.can_own_properties,
           membership.created_at
         from organization_memberships membership
         join organizations organization on organization.id = membership.organization_id
         where membership.user_id = $1
         order by membership.created_at desc`,
        [userId]
      );

      return result.rows.map(mapMembership);
    },

    async listMembershipsByOrganization(organizationId: string): Promise<OrganizationMembership[]> {
      const result = await pool.query<OrganizationMembershipRow>(
        `select
           membership.id,
           membership.user_id,
           membership.organization_id,
           organization.name as organization_name,
           membership.role,
           membership.status,
           membership.team_full_name, membership.team_phone,
           membership.can_own_properties,
           membership.created_at
         from organization_memberships membership
         join organizations organization on organization.id = membership.organization_id
         where membership.organization_id = $1
         order by membership.created_at desc`,
        [organizationId]
      );

      return result.rows.map(mapMembership);
    },

    async getMembershipByUserAndOrg(userId: string, organizationId: string): Promise<OrganizationMembership | null> {
      const result = await pool.query<OrganizationMembershipRow>(
        `select
           membership.id,
           membership.user_id,
           membership.organization_id,
           organization.name as organization_name,
           membership.role,
           membership.status,
           membership.team_full_name, membership.team_phone,
           membership.can_own_properties,
           membership.created_at
         from organization_memberships membership
         join organizations organization on organization.id = membership.organization_id
         where membership.user_id = $1 and membership.organization_id = $2`,
        [userId, organizationId]
      );

      return result.rows.length > 0 ? mapMembership(result.rows[0]) : null;
    },

    async getMembershipById(membershipId: string): Promise<OrganizationMembership | null> {
      const result = await pool.query<OrganizationMembershipRow>(
        `select
           membership.id,
           membership.user_id,
           membership.organization_id,
           organization.name as organization_name,
           membership.role,
           membership.status,
           membership.team_full_name, membership.team_phone,
           membership.can_own_properties,
           membership.created_at
         from organization_memberships membership
         join organizations organization on organization.id = membership.organization_id
         where membership.id = $1`,
        [membershipId]
      );

      return result.rows.length > 0 ? mapMembership(result.rows[0]) : null;
    },

    async createOrganizationMembership(
      input: CreateOrganizationMembershipRecordInput
    ): Promise<OrganizationMembership> {
      const result = await pool.query<OrganizationMembershipRow>(
        `insert into organization_memberships (
          id,
          organization_id,
          user_id,
          role,
          status,
          can_own_properties
        ) values ($1, $2, $3, $4, $5, $6)
        returning
          id,
          user_id,
          organization_id,
          role,
          status,
          can_own_properties,
          created_at,
          '' as organization_name`,
        [
          input.id,
          input.organizationId,
          input.userId,
          input.role,
          input.status,
          input.canOwnProperties
        ]
      );

      const nameResult = await pool.query<{ name: string }>(
        `select name from organizations where id = $1`,
        [input.organizationId]
      );

      return mapMembership({
        ...result.rows[0],
        organization_name: nameResult.rows[0]?.name ?? ""
      });
    },

    async updateMembershipStatus(
      userId: string,
      organizationId: string,
      status: "active" | "invited" | "inactive"
    ): Promise<OrganizationMembership | null> {
      const result = await pool.query<OrganizationMembershipRow>(
        `update organization_memberships membership
         set status = $3
         from organizations organization
         where membership.organization_id = organization.id
           and membership.user_id = $1
           and membership.organization_id = $2
         returning
           membership.id,
           membership.user_id,
           membership.organization_id,
           organization.name as organization_name,
           membership.role,
           membership.status,
           membership.team_full_name, membership.team_phone,
           membership.can_own_properties,
           membership.created_at`,
        [userId, organizationId, status]
      );

      return result.rows[0] ? mapMembership(result.rows[0]) : null;
    },

    async deleteMembershipsByUserId(userId: string): Promise<number> {
      const result = await pool.query(
        `delete from organization_memberships where user_id = $1`,
        [userId]
      );
      return result.rowCount ?? 0;
    },

    async deleteTenantMembershipsByUserId(userId: string): Promise<number> {
      const result = await pool.query(
        `delete from organization_memberships
         where user_id = $1
           and role = 'tenant'`,
        [userId]
      );
      return result.rowCount ?? 0;
    },

    async deleteTenantMembership(userId: string, organizationId: string): Promise<number> {
      const result = await pool.query(
        `delete from organization_memberships
         where user_id = $1
           and organization_id = $2
           and role = 'tenant'`,
        [userId, organizationId]
      );
      return result.rowCount ?? 0;
    },

    async listTeamMemberInvitationsByOrganization(organizationId: string): Promise<TeamMemberInvitation[]> {
      const result = await pool.query<TeamMemberInvitationRow>(
        `select
           invitation.id,
           invitation.organization_id,
           organization.name as organization_name,
           invitation.full_name, invitation.phone, invitation.function_codes,
           invitation.email,
           invitation.role,
           invitation.can_own_properties,
           invitation.expires_at,
           invitation.used_at,
           invitation.revoked_at,
           invitation.created_at
         from team_member_invitations invitation
         join organizations organization on organization.id = invitation.organization_id
         where invitation.organization_id = $1
         order by invitation.created_at desc`,
        [organizationId]
      );

      return result.rows.map(mapTeamMemberInvitation);
    },

    async revokeActiveTeamMemberInvitations(email: string, organizationId: string): Promise<void> {
      await pool.query(
        `update team_member_invitations
         set revoked_at = now()
         where organization_id = $1
           and lower(email) = lower($2)
           and used_at is null
           and revoked_at is null
           and expires_at > now()`,
        [organizationId, email]
      );
    },

    async createTeamMemberInvitation(input: CreateTeamMemberInvitationRecordInput): Promise<TeamMemberInvitation> {
      const result = await pool.query<TeamMemberInvitationRow>(
        `insert into team_member_invitations (
           id,
           organization_id,
           email,
           role,
           can_own_properties,
           token_hash,
           expires_at,
           created_by_user_id, full_name, phone, function_codes
         ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         returning
           id,
           organization_id,
           '' as organization_name,
           full_name, phone, function_codes,
           email,
           role,
           can_own_properties,
           expires_at,
           used_at,
           revoked_at,
           created_at`,
        [
          input.id,
          input.organizationId,
          input.email,
          input.role,
          input.canOwnProperties,
          input.tokenHash,
          input.expiresAtIso,
          input.createdByUserId, input.fullName ?? null, input.phone ?? null, input.functionCodes ?? []
        ]
      );

      const nameResult = await pool.query<{ name: string }>(
        `select name from organizations where id = $1`,
        [input.organizationId]
      );

      return mapTeamMemberInvitation({
        ...result.rows[0],
        organization_name: nameResult.rows[0]?.name ?? ""
      });
    },

    async getTeamMemberInvitationPreviewByTokenHash(tokenHash: string, brandId: string): Promise<TeamMemberInvitationPreviewRecord | null> {
      const result = await pool.query<TeamMemberInvitationPreviewRow>(
        `select
           invitation.id as invitation_id,
           invitation.organization_id,
           organization.name as organization_name,
           invitation.full_name, invitation.phone, invitation.function_codes,
           invitation.email,
           invitation.role,
           invitation.can_own_properties,
           invitation.expires_at
         from team_member_invitations invitation
         join organizations organization on organization.id = invitation.organization_id
         where invitation.token_hash = $1 and organization.brand_id = $2 and organization.status = 'active'
           and invitation.used_at is null
           and invitation.revoked_at is null
           and invitation.expires_at > now()`,
        [tokenHash, brandId]
      );

      return result.rows[0] ? mapTeamMemberInvitationPreview(result.rows[0]) : null;
    },

    async acceptTeamInvitation(input) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const reject = async () => {
          await client.query("rollback");
          return null;
        };
        const org = input.organizationId;
        // Serialize competing claims. Never trust contact details or roles from the accept body.
        const { rows: [invite] } = await client.query<TeamMemberInvitationRow & {
          created_by_user_id: string;
          principal_user_id: string;
        }>(
          `select i.*, o.principal_user_id
             from team_member_invitations i join organizations o on o.id = i.organization_id
            where i.token_hash = $1 and i.organization_id = $2 and o.brand_id = $3
              and lower(i.email) = lower($4) and i.role = 'operator' and o.status = 'active'
              and i.used_at is null and i.revoked_at is null and i.expires_at > clock_timestamp()
            for update of i for share of o`,
          [input.tokenHash, org, input.brandId, input.email]
        );
        if (!invite) return await reject();

        const { rows: [sender] } = await client.query<{ id: string }>(
          `select id from organization_memberships where organization_id = $1 and user_id = $2
              and role = 'operator' and status = 'active' for share`, [org, invite.created_by_user_id]
        );
        if (!sender) return await reject();
        const principal = invite.principal_user_id === invite.created_by_user_id;
        const { rows: grants } = await client.query<{ permissions: string[] }>(
          `select f.permissions from member_functions m join team_functions f
             on f.id = m.function_id and f.organization_id = m.organization_id
           where m.organization_id = $1 and m.member_id = $2 for share of m, f`, [org, sender.id]
        );
        if (grants.some(g => !Array.isArray(g.permissions) || g.permissions.some(p => typeof p !== "string"))) {
          return await reject();
        }
        const held = grants.flatMap(g => g.permissions);
        if (!principal && !held.includes("*") && !held.includes(Permission.MANAGE_TEAM)) return await reject();

        const { rows: targets } = await client.query<{
          id: string; functionCode: TeamFunctionCode; permissions: string[];
        }>(
          `select id, function_code as "functionCode", permissions from team_functions
           where organization_id = $1 and function_code = any($2::text[]) for share`,
          [org, invite.function_codes]
        );
        if (targets.length !== invite.function_codes.length ||
            !targets.every(target => Array.isArray(target.permissions) && target.permissions.every(p => typeof p === "string")
              && canDelegateTeamFunction(principal, held, target))) return await reject();

        const suspended = async (id: string) => (await client.query(
          "select 1 from platform_user_statuses where user_id::text = $1 and status = 'suspended'", [id]
        )).rows.length > 0;
        if (await suspended(invite.created_by_user_id)) return await reject();
        // Only create a new identity after locking and rechecking the invitation and grants.
        const userId = await input.resolveUserId();
        if (await suspended(userId)) return await reject();
        const { rows: [created] } = await client.query<{ id: string }>(
          `insert into organization_memberships
             (id, organization_id, user_id, role, status, can_own_properties, team_full_name, team_phone)
           values ($1, $2, $3, 'operator', 'active', $4, $5, $6)
           on conflict (organization_id, user_id) do nothing returning id`,
          [input.membershipId, org, userId, invite.can_own_properties, invite.full_name, invite.phone]
        );
        // Only legacy invitations can acknowledge an already active operator. Never change existing grants.
        if (!created && targets.length) return await reject();
        const member = created ?? (await client.query<{ id: string }>(
          `select id from organization_memberships where organization_id = $1 and user_id = $2
            and role = 'operator' and status = 'active' for share`, [org, userId]
        )).rows[0];
        if (!member) return await reject();
        for (const target of targets) {
          await client.query(
            `insert into member_functions (id, organization_id, member_id, function_id, assigned_by)
             values ($1, $2, $3, $4, $5)`,
            [randomUUID(), org, member.id, target.id, invite.created_by_user_id]
          );
        }
        const claimed = await client.query(
          `update team_member_invitations set used_at = clock_timestamp()
           where id = $1 and organization_id = $2 and used_at is null and revoked_at is null
             and expires_at > clock_timestamp()`, [invite.id, org]
        );
        if (claimed.rowCount !== 1) return await reject();
        await client.query("commit");
        return { userId, membershipId: member.id };
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    },

    async createOperatorAccount(
      input: CreateOperatorAccountRecordInput
    ): Promise<CreateOperatorAccountRecordOutput> {
      const client = await pool.connect();
      try {
        await client.query("begin");

        // Check if organization name already exists (case-insensitive)
        const checkResult = await client.query<{ count: string }>(
          `select count(*) as count from organizations where lower(name) = lower($1)`,
          [input.organizationName]
        );
        if (parseInt(checkResult.rows[0].count, 10) > 0) {
          throw new Error("ORGANIZATION_ALREADY_EXISTS");
        }

        const organizationResult = await client.query<OrganizationRow>(
          `insert into organizations (id, name, platform_experience, principal_user_id)
           values ($1, $2, $3, $4)
           returning id, name, logo_url, contact_email, contact_phone, contact_whatsapp, website_url, address, email_signature, status, created_at, registration_number, vat_number, capital, country, city, state, zip_code, platform_experience, brand_id, reseller_id, principal_user_id`,
          [input.organizationId, input.organizationName, input.platformExperience, input.userId]
        );

        const membership = await createMembership(client, input);

        await client.query("commit");

        return {
          organization: mapOrganization(organizationResult.rows[0]),
          membership
        };
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    }
  };
}

export function createAuthRepositoryFromEnv(env: DatabaseEnvSource): AuthRepository {
  const envResult = readDatabaseEnv(env);
  if (!envResult.success) {
    throw new Error(envResult.error);
  }

  return createPostgresAuthRepository(getSharedPool(envResult.data.connectionString));
}