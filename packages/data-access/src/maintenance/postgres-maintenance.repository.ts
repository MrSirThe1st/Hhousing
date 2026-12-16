import type { Pool, QueryResultRow } from "pg";
import {
  type BrandMaintenanceSettings,
  type GlobalMaintenanceSettings,
  type PlatformMaintenanceSnapshot
} from "@hhousing/domain";
import type { DatabaseEnvSource } from "../database/database-env";
import { readDatabaseEnv } from "../database/database-env";
import { getSharedPool } from "../pg-pool";
import type {
  HostMaintenanceLookup,
  PlatformMaintenanceRepository,
  SetBrandMaintenanceInput,
  SetGlobalMaintenanceInput
} from "./maintenance-record.types";

interface GlobalRow extends QueryResultRow {
  enabled: boolean;
  message_fr: string | null;
  updated_at: Date | string | null;
  updated_by_user_id: string | null;
}

interface BrandRow extends QueryResultRow {
  brand_id: string;
  slug: string;
  display_name: string;
  enabled: boolean;
  message_fr: string | null;
  status: "active" | "inactive";
}

interface HostLookupRow extends QueryResultRow {
  brand_id: string;
  slug: string;
  display_name: string;
  primary_color: string;
  logo_url: string | null;
  support_email: string | null;
  brand_maintenance_enabled: boolean;
  brand_maintenance_message_fr: string | null;
  brand_status: "active" | "inactive";
  global_maintenance_enabled: boolean;
  global_maintenance_message_fr: string | null;
}

function isMaintenanceSchemaUnavailable(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const message = error.message;
  return (
    /platform_runtime_settings/i.test(message)
    || /maintenance_enabled/i.test(message)
    || /maintenance_message_fr/i.test(message)
    || /does not exist/i.test(message)
  );
}

function mapGlobal(row: GlobalRow | undefined): GlobalMaintenanceSettings {
  return {
    enabled: row?.enabled === true,
    messageFr: row?.message_fr ?? null,
    updatedAtIso: row?.updated_at
      ? new Date(row.updated_at).toISOString()
      : null,
    updatedByUserId: row?.updated_by_user_id ?? null
  };
}

function mapBrand(row: BrandRow): BrandMaintenanceSettings {
  return {
    brandId: row.brand_id,
    slug: row.slug,
    displayName: row.display_name,
    enabled: row.enabled === true,
    messageFr: row.message_fr,
    status: row.status
  };
}

export function createPostgresMaintenanceRepository(pool: Pool): PlatformMaintenanceRepository {
  return {
    async getSnapshot(): Promise<PlatformMaintenanceSnapshot> {
      try {
        const [globalResult, brandsResult] = await Promise.all([
          pool.query<GlobalRow>(
            `select
               global_maintenance_enabled as enabled,
               global_maintenance_message_fr as message_fr,
               updated_at,
               updated_by_user_id::text as updated_by_user_id
             from platform_runtime_settings
             where id = 'default'
             limit 1`
          ),
          pool.query<BrandRow>(
            `select
               id as brand_id,
               slug,
               display_name,
               maintenance_enabled as enabled,
               maintenance_message_fr as message_fr,
               status
             from brands
             order by slug asc`
          )
        ]);

        return {
          global: mapGlobal(globalResult.rows[0]),
          brands: brandsResult.rows.map(mapBrand)
        };
      } catch (error) {
        if (isMaintenanceSchemaUnavailable(error)) {
          throw new Error("MAINTENANCE_SCHEMA_UNAVAILABLE");
        }
        throw error;
      }
    },

    async setGlobalMaintenance(
      input: SetGlobalMaintenanceInput
    ): Promise<GlobalMaintenanceSettings> {
      try {
        const result = await pool.query<GlobalRow>(
          `insert into platform_runtime_settings (
             id, global_maintenance_enabled, global_maintenance_message_fr,
             updated_at, updated_by_user_id
           ) values ('default', $1, $2, now(), $3::uuid)
           on conflict (id) do update set
             global_maintenance_enabled = excluded.global_maintenance_enabled,
             global_maintenance_message_fr = excluded.global_maintenance_message_fr,
             updated_at = now(),
             updated_by_user_id = excluded.updated_by_user_id
           returning
             global_maintenance_enabled as enabled,
             global_maintenance_message_fr as message_fr,
             updated_at,
             updated_by_user_id::text as updated_by_user_id`,
          [
            input.enabled,
            input.messageFr?.trim() || null,
            input.updatedByUserId
          ]
        );
        return mapGlobal(result.rows[0]);
      } catch (error) {
        if (isMaintenanceSchemaUnavailable(error)) {
          throw new Error("MAINTENANCE_SCHEMA_UNAVAILABLE");
        }
        throw error;
      }
    },

    async setBrandMaintenance(
      input: SetBrandMaintenanceInput
    ): Promise<BrandMaintenanceSettings> {
      try {
        const result = await pool.query<BrandRow>(
          `update brands
           set
             maintenance_enabled = $2,
             maintenance_message_fr = $3,
             updated_at = now()
           where id = $1
           returning
             id as brand_id,
             slug,
             display_name,
             maintenance_enabled as enabled,
             maintenance_message_fr as message_fr,
             status`,
          [
            input.brandId,
            input.enabled,
            input.messageFr?.trim() || null
          ]
        );
        const row = result.rows[0];
        if (!row) {
          throw new Error("BRAND_NOT_FOUND");
        }
        return mapBrand(row);
      } catch (error) {
        if (error instanceof Error && error.message === "BRAND_NOT_FOUND") {
          throw error;
        }
        if (isMaintenanceSchemaUnavailable(error)) {
          throw new Error("MAINTENANCE_SCHEMA_UNAVAILABLE");
        }
        throw error;
      }
    },

    async lookupHostMaintenance(hostname: string): Promise<HostMaintenanceLookup | null> {
      const normalized = hostname.trim().toLowerCase();
      if (!normalized) {
        return null;
      }

      try {
        const result = await pool.query<HostLookupRow>(
          `select
             b.id as brand_id,
             b.slug,
             b.display_name,
             b.primary_color,
             b.logo_url,
             b.support_email,
             b.maintenance_enabled as brand_maintenance_enabled,
             b.maintenance_message_fr as brand_maintenance_message_fr,
             b.status as brand_status,
             coalesce(s.global_maintenance_enabled, false) as global_maintenance_enabled,
             s.global_maintenance_message_fr as global_maintenance_message_fr
           from brand_hosts h
           join brands b on b.id = h.brand_id
           left join platform_runtime_settings s on s.id = 'default'
           where lower(h.hostname) = $1
           limit 1`,
          [normalized]
        );
        const row = result.rows[0];
        if (!row) {
          return null;
        }
        return {
          brandId: row.brand_id,
          slug: row.slug,
          displayName: row.display_name,
          primaryColor: row.primary_color,
          logoUrl: row.logo_url,
          supportEmail: row.support_email,
          brandMaintenanceEnabled: row.brand_maintenance_enabled === true,
          brandMaintenanceMessageFr: row.brand_maintenance_message_fr,
          brandStatus: row.brand_status,
          globalMaintenanceEnabled: row.global_maintenance_enabled === true,
          globalMaintenanceMessageFr: row.global_maintenance_message_fr
        };
      } catch (error) {
        if (isMaintenanceSchemaUnavailable(error)) {
          throw new Error("MAINTENANCE_SCHEMA_UNAVAILABLE");
        }
        throw error;
      }
    }
  };
}

export function createMaintenanceRepositoryFromEnv(
  env: DatabaseEnvSource
): PlatformMaintenanceRepository {
  const envResult = readDatabaseEnv(env);
  if (!envResult.success) {
    throw new Error(envResult.error);
  }
  return createPostgresMaintenanceRepository(getSharedPool(envResult.data.connectionString));
}
