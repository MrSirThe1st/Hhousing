import { Pool } from "pg";
import { accountDeletionDecision } from "./account-deletion-guard";

export type AccountDeletionProtection = {
  principalOrganizationCount: number;
  isPlatformAdmin: boolean;
  isResellerAdmin: boolean;
  hasOwnerPortalAccess: boolean;
};

/**
 * Auth deletion is blocked while the user is principal of any organization,
 * still holds a platform or reseller administrator assignment, or still has
 * owner-portal access. Those rows cascade from auth.users and must stay.
 * Assignment and owner-portal rows are checked regardless of active/inactive status.
 */
export async function loadAccountDeletionProtection(
  userId: string,
  pool?: Pool
): Promise<AccountDeletionProtection> {
  const ownedPool = pool ?? new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 1
  });

  try {
    const principalResult = await ownedPool.query<{ organization_id: string }>(
      `select id as organization_id
       from organizations
       where principal_user_id = $1`,
      [userId]
    );
    const platformAdminResult = await ownedPool.query<{ user_id: string }>(
      `select user_id
       from platform_admins
       where user_id = $1::uuid
       limit 1`,
      [userId]
    );
    const resellerAdminResult = await ownedPool.query<{ user_id: string }>(
      `select user_id
       from reseller_admins
       where user_id = $1::uuid
       limit 1`,
      [userId]
    );
    const ownerPortalResult = await ownedPool.query<{ user_id: string }>(
      `select user_id::text as user_id
       from owner_portal_accesses
       where user_id = $1::uuid
       limit 1`,
      [userId]
    );

    return {
      principalOrganizationCount: principalResult.rows.length,
      isPlatformAdmin: platformAdminResult.rows.length > 0,
      isResellerAdmin: resellerAdminResult.rows.length > 0,
      hasOwnerPortalAccess: ownerPortalResult.rows.length > 0
    };
  } finally {
    if (!pool) {
      await ownedPool.end();
    }
  }
}

export function canDeleteAuthAccount(protection: AccountDeletionProtection): boolean {
  return accountDeletionDecision(protection) === "continue" && !protection.hasOwnerPortalAccess;
}
