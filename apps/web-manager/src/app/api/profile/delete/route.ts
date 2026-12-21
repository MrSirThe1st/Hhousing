import { accountDeletionDecision, accountDeletionRefusalMessage } from "../../../../api/profile/account-deletion-guard";
import { extractAuthSessionFromCookies } from "../../../../auth/session-adapter";
import { requireOperatorSession } from "../../../../api/shared";
import { createClient } from "@supabase/supabase-js";
import { Pool } from "pg";
import { jsonResponse } from "../../shared";

export async function POST(): Promise<Response> {
  const access = requireOperatorSession(await extractAuthSessionFromCookies());
  if (!access.success) {
    return jsonResponse(access.code === "UNAUTHORIZED" ? 401 : 403, {
      success: false,
      code: access.code,
      error: access.error
    });
  }

  const userId = access.data.userId;

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 1
  });

  const client = await pool.connect();
  let remainingMembershipCount = 0;

  try {
    await client.query("BEGIN");

    const principalResult = await client.query<{ organization_id: string }>(
      `select id as organization_id
       from organizations
       where principal_user_id = $1`,
      [userId]
    );
    const platformAdminResult = await client.query<{ user_id: string }>(
      `select user_id
       from platform_admins
       where user_id = $1::uuid
       limit 1`,
      [userId]
    );
    const resellerAdminResult = await client.query<{ user_id: string }>(
      `select user_id
       from reseller_admins
       where user_id = $1::uuid
       limit 1`,
      [userId]
    );

    const protection = {
      principalOrganizationCount: principalResult.rows.length,
      isPlatformAdmin: platformAdminResult.rows.length > 0,
      isResellerAdmin: resellerAdminResult.rows.length > 0
    };

    if (accountDeletionDecision(protection) === "refuse") {
      await client.query("ROLLBACK");
      return jsonResponse(409, {
        success: false,
        code: "ACCOUNT_DELETION_UNAVAILABLE",
        error: accountDeletionRefusalMessage(protection)
      });
    }

    // Remove only this user's operator memberships. Tenant memberships, other
    // members, administrator assignments, organizations and operational records stay.
    await client.query(
      `delete from member_functions
       where member_id in (
         select id from organization_memberships
         where user_id = $1
           and role = 'operator'
       )`,
      [userId]
    );
    await client.query(
      `delete from organization_memberships
       where user_id = $1
         and role = 'operator'`,
      [userId]
    );

    const remaining = await client.query<{ count: string }>(
      `select count(*)::text as count
       from organization_memberships
       where user_id = $1`,
      [userId]
    );
    remainingMembershipCount = Number(remaining.rows[0]?.count ?? "0");

    const ownerPortalResult = await client.query<{ user_id: string }>(
      `select user_id::text as user_id
       from owner_portal_accesses
       where user_id = $1::uuid
       limit 1`,
      [userId]
    );
    if (ownerPortalResult.rows.length > 0) {
      remainingMembershipCount = Math.max(remainingMembershipCount, 1);
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Database deletion failed:", error);
    return jsonResponse(500, {
      success: false,
      code: "DATABASE_ERROR",
      error: "Impossible de supprimer les données de la base de données."
    });
  } finally {
    client.release();
    await pool.end();
  }

  if (remainingMembershipCount > 0) {
    return jsonResponse(200, {
      success: true,
      message: "Accès opérateur supprimé. Le compte d'authentification est conservé pour les autres accès restants."
    });
  }

  try {
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );

    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (deleteError) {
      console.error("Supabase Auth deletion failed:", deleteError);
      return jsonResponse(500, {
        success: false,
        code: "AUTH_ERROR",
        error: `Erreur d'authentification: ${deleteError.message}`
      });
    }
  } catch (error) {
    console.error("Supabase client failed:", error);
    return jsonResponse(500, {
      success: false,
      code: "AUTH_ERROR",
      error: "Impossible de supprimer l'utilisateur du service d'authentification."
    });
  }

  return jsonResponse(200, {
    success: true,
    message: "Compte supprimé avec succès."
  });
}
