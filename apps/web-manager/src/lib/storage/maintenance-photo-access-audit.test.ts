import { describe, expect, it } from "vitest";
import { Client } from "pg";
import {
  canonicalMaintenancePhotoKey,
  isOrganizationScopedMaintenancePhoto
} from "./maintenance-photo-scope";

const enabled = process.env.PHASE5_PHOTO_AUDIT === "1" && Boolean(process.env.DATABASE_URL);
const describeAudit = enabled ? describe : describe.skip;

describeAudit("maintenance photo access audit", () => {
  it("counts references the signing rule would stop serving", async () => {
    const databaseUrl = process.env.DATABASE_URL ?? "";
    const host = databaseUrl.match(/@([^/:?]+)/)?.[1] ?? "unknown";
    const client = new Client({ connectionString: databaseUrl, statement_timeout: 20000 });
    await client.connect();
    try {
      await client.query("set default_transaction_read_only = on");
      const references = await client.query<{ id: string; organization_id: string; photo: string }>(
        `select mr.id, mr.organization_id, photo
         from maintenance_requests mr
         cross join lateral unnest(coalesce(mr.photo_urls, '{}')) as photo`
      );
      const requests = await client.query(
        `select count(*)::int as requests,
                count(*) filter (where coalesce(cardinality(photo_urls), 0) > 0)::int as requests_with_photos
         from maintenance_requests`
      );
      let storageShapes: unknown = null;
      try {
        const storage = await client.query(
          `select
             case
               when split_part(name, '/', 2) = 'maintenance' then 'org_maintenance_prefix'
               when position('/' in name) > 0 then 'other_multi_segment'
               else 'single_segment'
             end as shape,
             count(*)::int as objects
           from storage.objects
           where bucket_id = 'maintenance-photos'
           group by 1
           order by 1`
        );
        storageShapes = storage.rows;
      } catch (error) {
        storageShapes = [{ shape: "unavailable", objects: 0, code: error instanceof Error && "code" in error ? String(error.code) : "query_failed" }];
      }

      const counts = {
        accessible_org_scoped: 0,
        inaccessible_legacy_or_other: 0,
        inaccessible_unparsed: 0
      };
      const requestsLosingAny = new Set<string>();
      const organizationsLosingAny = new Set<string>();
      for (const row of references.rows) {
        const canonical = canonicalMaintenancePhotoKey(row.photo);
        const accessible = canonical !== null && isOrganizationScopedMaintenancePhoto(canonical, row.organization_id);
        if (accessible) {
          counts.accessible_org_scoped += 1;
        } else {
          if (canonical === null) {
            counts.inaccessible_unparsed += 1;
          } else {
            counts.inaccessible_legacy_or_other += 1;
          }
          requestsLosingAny.add(row.id);
          organizationsLosingAny.add(row.organization_id);
        }
      }

      const report = {
        host,
        requests: requests.rows[0],
        photoReferences: references.rows.length,
        counts,
        organizationsWithAnInaccessiblePhoto: organizationsLosingAny.size,
        requestsWithAnInaccessiblePhoto: requestsLosingAny.size,
        storageShapes
      };
      console.log(`PHOTO_AUDIT ${JSON.stringify(report)}`);
      expect(report.photoReferences).toBeGreaterThanOrEqual(0);
    } finally {
      await client.end();
    }
  });
});
