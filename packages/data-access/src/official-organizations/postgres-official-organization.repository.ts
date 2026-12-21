import { CORE_MODULE_KEYS, type Organization, type OrganizationKind, type OrganizationVerificationStatus } from "@hhousing/domain";
import { type Pool, type PoolClient, type QueryResultRow } from "pg";
import { getSharedPool } from "../pg-pool";
import { readDatabaseEnv, type DatabaseEnvSource } from "../database/database-env";
import type { OfficialOrganizationRepository } from "./official-organization-record.types";

export const PLATFORM_OPERATING_ORG_ID = "org_haraka_operating";
export const PLATFORM_OPERATING_ORG_NAME = "Haraka Property";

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
  brand_id: string | null;
  reseller_id: string | null;
  org_kind: string | null;
  reporting_currency: string | null;
  principal_user_id: string | null;
  verification_status: string | null;
}

const ORGANIZATION_SELECT = `
  id, name, logo_url, contact_email, contact_phone, contact_whatsapp, website_url,
  address, email_signature, status, created_at, registration_number, vat_number,
  capital, country, city, state, zip_code, platform_experience, brand_id, reseller_id,
  org_kind, reporting_currency, principal_user_id, verification_status
`;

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
    resellerId: row.reseller_id,
    orgKind: (row.org_kind ?? "customer") as OrganizationKind,
    reportingCurrency: row.reporting_currency?.trim() || "USD",
    principalUserId: row.principal_user_id,
    verificationStatus: row.verification_status === "verified" ? "verified" : "unverified"
  };
}

async function withTransaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function attachPrincipalMembership(
  client: PoolClient,
  organizationId: string,
  userId: string
): Promise<void> {
  await client.query(
    `insert into organization_memberships (
       id, organization_id, user_id, role, status, can_own_properties
     ) values ($1, $2, $3::uuid, 'operator', 'active', true)
     on conflict (organization_id, user_id) do update set
       status = 'active',
       role = 'operator',
       can_own_properties = true`,
    [`mem_official_${organizationId}_${userId}`, organizationId, userId]
  );
}

async function detachNonPrincipalAdministratorMemberships(
  client: PoolClient,
  organizationId: string,
  principalUserId: string,
  scope: { kind: "platform" } | { kind: "reseller"; resellerId: string }
): Promise<void> {
  if (scope.kind === "platform") {
    await client.query(
      `delete from organization_memberships membership
       where membership.organization_id = $1
         and membership.user_id <> $2
         and membership.role = 'operator'
         and exists (
           select 1
           from platform_admins admin
           where admin.user_id::text = membership.user_id
         )`,
      [organizationId, principalUserId]
    );
    return;
  }

  await client.query(
    `delete from organization_memberships membership
     where membership.organization_id = $1
       and membership.user_id <> $2
       and membership.role = 'operator'
       and exists (
         select 1
         from reseller_admins admin
         where admin.user_id::text = membership.user_id
           and admin.reseller_id = $3
       )`,
    [organizationId, principalUserId, scope.resellerId]
  );
}

async function ensureComplimentaryResellerPackage(
  client: PoolClient,
  resellerId: string,
  organizationId: string
): Promise<void> {
  const packageId = `pkg_official_core_${resellerId}`;
  await client.query(
    `insert into commercial_packages (
       id, reseller_id, code, name, description, status, is_default
     ) values ($1, $2, 'official_core', 'Core interne', 'Complimentary full Core for the official operating organization', 'active', false)
     on conflict (id) do nothing`,
    [packageId, resellerId]
  );

  for (const moduleKey of CORE_MODULE_KEYS) {
    await client.query(
      `insert into package_entitlements (package_id, module_key, enabled)
       values ($1, $2, true)
       on conflict (package_id, module_key) do update set enabled = true`,
      [packageId, moduleKey]
    );
  }

  await client.query(
    `insert into organization_subscriptions (id, organization_id, package_id, status, starts_at)
     values ($1, $2, $3, 'active', now())
     on conflict (organization_id) do update set
       package_id = excluded.package_id,
       status = 'active'`,
    [`sub_official_${organizationId}`, organizationId, packageId]
  );
}

export function createPostgresOfficialOrganizationRepository(
  pool: Pool
): OfficialOrganizationRepository {
  return {
    async designatePlatformPrincipal(userId: string): Promise<Organization> {
      return withTransaction(pool, async (client) => {
        const admin = await client.query(
          `select 1 from platform_admins where user_id = $1::uuid and status = 'active' limit 1`,
          [userId]
        );
        if ((admin.rowCount ?? 0) === 0) {
          throw new Error("PLATFORM_PRINCIPAL_MUST_BE_ACTIVE_ADMIN");
        }

        await client.query(`update platform_admins set is_principal = false where is_principal = true`);
        await client.query(
          `update platform_admins set is_principal = true where user_id = $1::uuid`,
          [userId]
        );

        const existing = await client.query<OrganizationRow>(
          `select ${ORGANIZATION_SELECT}
           from organizations
           where org_kind = 'platform_operating'
           limit 1`
        );

        const organizationId = existing.rows[0]?.id ?? PLATFORM_OPERATING_ORG_ID;
        if (!existing.rows[0]) {
          await client.query(
            `insert into organizations (
               id, name, brand_id, reseller_id, org_kind, status, platform_experience, principal_user_id
             ) values ($1, $2, 'brand_haraka', null, 'platform_operating', 'active', 'entreprise', $3)
             on conflict (id) do update set
               org_kind = 'platform_operating',
               principal_user_id = excluded.principal_user_id,
               status = 'active'`,
            [organizationId, PLATFORM_OPERATING_ORG_NAME, userId]
          );
        } else {
          await client.query(
            `update organizations
             set principal_user_id = $2, status = 'active'
             where id = $1`,
            [organizationId, userId]
          );
        }

        await attachPrincipalMembership(client, organizationId, userId);
        await detachNonPrincipalAdministratorMemberships(client, organizationId, userId, {
          kind: "platform"
        });

        const loaded = await client.query<OrganizationRow>(
          `select ${ORGANIZATION_SELECT} from organizations where id = $1`,
          [organizationId]
        );
        if (!loaded.rows[0]) {
          throw new Error("PLATFORM_OPERATING_ORG_MISSING");
        }
        return mapOrganization(loaded.rows[0]);
      });
    },

    async designateResellerPrincipal(resellerId: string, userId: string): Promise<Organization> {
      return withTransaction(pool, async (client) => {
        const admin = await client.query(
          `select 1
           from reseller_admins
           where user_id = $1::uuid
             and reseller_id = $2
             and status = 'active'
           limit 1`,
          [userId, resellerId]
        );
        if ((admin.rowCount ?? 0) === 0) {
          throw new Error("RESELLER_PRINCIPAL_MUST_BE_ACTIVE_ADMIN");
        }

        await client.query(
          `update reseller_admins set is_principal = false where reseller_id = $1 and is_principal = true`,
          [resellerId]
        );
        await client.query(
          `update reseller_admins
           set is_principal = true
           where user_id = $1::uuid and reseller_id = $2`,
          [userId, resellerId]
        );

        const reseller = await client.query<{ brand_id: string; display_name: string }>(
          `select brand_id, display_name from resellers where id = $1 limit 1`,
          [resellerId]
        );
        const resellerRow = reseller.rows[0];
        if (!resellerRow) {
          throw new Error("RESELLER_NOT_FOUND");
        }

        const existing = await client.query<OrganizationRow>(
          `select ${ORGANIZATION_SELECT}
           from organizations
           where reseller_id = $1
             and org_kind = 'reseller_operating'
           limit 1`,
          [resellerId]
        );

        const organizationId = existing.rows[0]?.id ?? `org_${resellerId}_operating`;
        if (!existing.rows[0]) {
          await client.query(
            `insert into organizations (
               id, name, brand_id, reseller_id, org_kind, status, platform_experience, principal_user_id
             ) values ($1, $2, $3, $4, 'reseller_operating', 'active', 'entreprise', $5)`,
            [
              organizationId,
              `${resellerRow.display_name} Operating`,
              resellerRow.brand_id,
              resellerId,
              userId
            ]
          );
        } else {
          await client.query(
            `update organizations
             set principal_user_id = $2, status = 'active'
             where id = $1`,
            [organizationId, userId]
          );
        }

        await attachPrincipalMembership(client, organizationId, userId);
        await detachNonPrincipalAdministratorMemberships(client, organizationId, userId, {
          kind: "reseller",
          resellerId
        });
        await ensureComplimentaryResellerPackage(client, resellerId, organizationId);

        const loaded = await client.query<OrganizationRow>(
          `select ${ORGANIZATION_SELECT} from organizations where id = $1`,
          [organizationId]
        );
        if (!loaded.rows[0]) {
          throw new Error("RESELLER_OPERATING_ORG_MISSING");
        }
        return mapOrganization(loaded.rows[0]);
      });
    },

    async transferPlatformPrincipal(nextUserId: string): Promise<void> {
      await this.designatePlatformPrincipal(nextUserId);
    },

    async transferResellerPrincipal(resellerId: string, nextUserId: string): Promise<void> {
      await this.designateResellerPrincipal(resellerId, nextUserId);
    },

    async isPlatformPrincipal(userId: string): Promise<boolean> {
      const result = await pool.query<{ exists: boolean }>(
        `select exists(
           select 1 from platform_admins
           where user_id = $1::uuid and status = 'active' and is_principal = true
         ) as exists`,
        [userId]
      );
      return result.rows[0]?.exists === true;
    },

    async isResellerPrincipal(resellerId: string, userId: string): Promise<boolean> {
      const result = await pool.query<{ exists: boolean }>(
        `select exists(
           select 1 from reseller_admins
           where user_id = $1::uuid
             and reseller_id = $2
             and status = 'active'
             and is_principal = true
         ) as exists`,
        [userId, resellerId]
      );
      return result.rows[0]?.exists === true;
    },

    async getPlatformOperatingOrganization(): Promise<Organization | null> {
      const result = await pool.query<OrganizationRow>(
        `select ${ORGANIZATION_SELECT}
         from organizations
         where org_kind = 'platform_operating'
         limit 1`
      );
      return result.rows[0] ? mapOrganization(result.rows[0]) : null;
    },

    async getResellerOperatingOrganization(resellerId: string): Promise<Organization | null> {
      const result = await pool.query<OrganizationRow>(
        `select ${ORGANIZATION_SELECT}
         from organizations
         where reseller_id = $1
           and org_kind = 'reseller_operating'
         limit 1`,
        [resellerId]
      );
      return result.rows[0] ? mapOrganization(result.rows[0]) : null;
    },

    async setOrganizationVerificationStatus(
      organizationId: string,
      status: OrganizationVerificationStatus
    ): Promise<Organization | null> {
      const result = await pool.query<OrganizationRow>(
        `update organizations
         set verification_status = $2
         where id = $1
         returning ${ORGANIZATION_SELECT}`,
        [organizationId, status]
      );
      return result.rows[0] ? mapOrganization(result.rows[0]) : null;
    },

    async countActivePlatformAdmins(): Promise<number> {
      const result = await pool.query<{ count: string }>(
        `select count(*)::text as count from platform_admins where status = 'active'`
      );
      return parseInt(result.rows[0]?.count ?? "0", 10);
    },

    async countActiveResellerAdmins(resellerId: string): Promise<number> {
      const result = await pool.query<{ count: string }>(
        `select count(*)::text as count
         from reseller_admins
         where reseller_id = $1 and status = 'active'`,
        [resellerId]
      );
      return parseInt(result.rows[0]?.count ?? "0", 10);
    }
  };
}

export function createOfficialOrganizationRepositoryFromEnv(
  env: DatabaseEnvSource
): OfficialOrganizationRepository {
  const envResult = readDatabaseEnv(env);
  if (!envResult.success) {
    throw new Error(envResult.error);
  }
  return createPostgresOfficialOrganizationRepository(getSharedPool(envResult.data.connectionString));
}
