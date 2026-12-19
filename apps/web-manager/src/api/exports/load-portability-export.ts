import type { PoolClient } from "pg";
import { assertExportCount, MaintenancePhotoPathError, PORTABILITY_LIMITS } from "./portability-package";
import { DOCUMENTS_BUCKET, MAINTENANCE_PHOTOS_BUCKET, extractStorageObjectPath, assertObjectPathInOrganization } from "../../lib/storage/documents-storage";
import { canonicalMaintenancePhotoKey, decideMaintenancePhotoExport } from "../../lib/storage/maintenance-photo-scope";

export type DocumentExportDecision =
  | { action: "include"; objectPath: string }
  | { action: "withhold"; reason: "document_path_missing" }
  | { action: "reject"; reason: "document_path_outside_org" };

/**
 * Missing or non-storage references stay in the manifest as withheld attachments.
 * Unsafe and cross-organization object paths still stop the export.
 */
export function decideDocumentExport(fileUrl: string, organizationId: string): DocumentExportDecision {
  const extractedPath = extractStorageObjectPath(fileUrl);
  if (!extractedPath) {
    return { action: "withhold", reason: "document_path_missing" };
  }
  let objectPath = extractedPath;
  try {
    objectPath = decodeURIComponent(extractedPath);
  } catch {
    return { action: "reject", reason: "document_path_outside_org" };
  }
  const documentOwned = objectPath.split("/")[0] === organizationId
    && assertObjectPathInOrganization(objectPath, organizationId)
    && !objectPath.includes("..");
  if (!documentOwned) {
    return { action: "reject", reason: "document_path_outside_org" };
  }
  return { action: "include", objectPath };
}

interface FileRef {
  id: string;
  bucket: string;
  objectPath: string;
  zipPath: string;
}

export async function loadPortabilityExport(client: PoolClient, organizationId: string, propertyIds: string[]) {
  const properties = await client.query(
    `select id, name, address, city, country_code, property_type, status
     from properties
     where organization_id = $1 and id = any($2::text[])
     limit $3`,
    [organizationId, propertyIds, PORTABILITY_LIMITS.properties + 1]
  );
  assertExportCount("properties", properties.rows.length, PORTABILITY_LIMITS.properties);

  const units = await client.query(
    `select id, property_id, unit_number, status, currency_code, monthly_rent_amount
     from units
     where organization_id = $1 and property_id = any($2::text[])
     limit $3`,
    [organizationId, propertyIds, PORTABILITY_LIMITS.units + 1]
  );
  assertExportCount("units", units.rows.length, PORTABILITY_LIMITS.units);
  const unitIds = units.rows.map((row) => String(row.id));

  const tenants = await client.query(
    `select distinct t.id, t.full_name, t.email
     from tenants t
     join leases l on l.tenant_id = t.id and l.organization_id = t.organization_id
     where t.organization_id = $1 and l.unit_id = any($2::text[])
     limit $3`,
    [organizationId, unitIds, PORTABILITY_LIMITS.tenants + 1]
  );
  assertExportCount("tenants", tenants.rows.length, PORTABILITY_LIMITS.tenants);

  const leases = await client.query(
    `select id, unit_id, tenant_id, status, currency_code, monthly_rent_amount, start_date, end_date
     from leases
     where organization_id = $1 and unit_id = any($2::text[])
     limit $3`,
    [organizationId, unitIds, PORTABILITY_LIMITS.leases + 1]
  );
  assertExportCount("leases", leases.rows.length, PORTABILITY_LIMITS.leases);
  const leaseIds = leases.rows.map((row) => String(row.id));

  const invoices = await client.query(
    `select id, lease_id, tenant_id, property_id, unit_id, period, currency_code, total_amount, amount_paid, status
     from invoices
     where organization_id = $1 and property_id = any($2::text[])
     limit $3`,
    [organizationId, propertyIds, PORTABILITY_LIMITS.invoices + 1]
  );
  assertExportCount("invoices", invoices.rows.length, PORTABILITY_LIMITS.invoices);

  const payments = await client.query(
    `select id, lease_id, tenant_id, amount, currency_code, status, payment_kind, due_date
     from payments
     where organization_id = $1 and lease_id = any($2::text[])
     limit $3`,
    [organizationId, leaseIds, PORTABILITY_LIMITS.payments + 1]
  );
  assertExportCount("payments", payments.rows.length, PORTABILITY_LIMITS.payments);

  const ledger = await client.query(
    `select ledger_event_id, lease_id, source_type, source_id, entry_type, category_code, amount, currency_code, status
     from finance_ledger_entries
     where organization_id = $1 and lease_id = any($2::text[])
     limit $3`,
    [organizationId, leaseIds, PORTABILITY_LIMITS.ledgerEntries + 1]
  );
  assertExportCount("ledgerEntries", ledger.rows.length, PORTABILITY_LIMITS.ledgerEntries);

  const documents = await client.query(
    `select id, file_name, file_url, mime_type, attachment_type, attachment_id
     from documents
     where organization_id = $1
       and (
         (attachment_type = 'property' and attachment_id = any($2::text[]))
         or (attachment_type = 'unit' and attachment_id = any($3::text[]))
         or (attachment_type = 'lease' and attachment_id = any($4::text[]))
         or (attachment_type = 'tenant' and attachment_id = any($5::text[]))
       )
     limit $6`,
    [organizationId, propertyIds, unitIds, leaseIds, tenants.rows.map((row) => String(row.id)), PORTABILITY_LIMITS.documents + 1]
  );
  assertExportCount("documents", documents.rows.length, PORTABILITY_LIMITS.documents);

  const maintenance = await client.query(
    `select id, unit_id, tenant_id, status, title, photo_urls
     from maintenance_requests
     where organization_id = $1 and unit_id = any($2::text[])
     limit $3`,
    [organizationId, unitIds, PORTABILITY_LIMITS.maintenance + 1]
  );
  assertExportCount("maintenance", maintenance.rows.length, PORTABILITY_LIMITS.maintenance);

  const rawPhotos = maintenance.rows.flatMap((row) =>
    Array.isArray(row.photo_urls) ? row.photo_urls.map((photo: unknown) => String(photo)) : []
  );
  const contested = rawPhotos.length === 0
    ? { rows: [] as Array<{ photo: string }> }
    : await client.query<{ photo: string }>(
      `select photo
       from maintenance_requests mr
       cross join lateral unnest(coalesce(mr.photo_urls, '{}')) as photo
       where mr.organization_id <> $1`,
      [organizationId]
    );
  const contestedKeys = new Set(
    contested.rows
      .map((row) => canonicalMaintenancePhotoKey(row.photo))
      .filter((key): key is string => key !== null)
  );

  const files: FileRef[] = [];
  const withheldPhotos: Array<{ requestId: string; index: number; reason: string }> = [];
  const withheldDocuments: Array<{ id: string; reason: string }> = [];
  for (const document of documents.rows) {
    const decision = decideDocumentExport(String(document.file_url ?? ""), organizationId);
    if (decision.action === "reject") {
      throw new Error(`DOCUMENT_PATH_OUTSIDE_ORG:${document.id}`);
    }
    if (decision.action === "withhold") {
      withheldDocuments.push({ id: String(document.id), reason: decision.reason });
      continue;
    }
    files.push({
      id: String(document.id),
      bucket: DOCUMENTS_BUCKET,
      objectPath: decision.objectPath,
      zipPath: `files/documents/${document.id}-${String(document.file_name ?? "file").replace(/[^\w.\-]+/g, "_")}`
    });
  }
  for (const request of maintenance.rows) {
    const photoValues: unknown[] = Array.isArray(request.photo_urls) ? request.photo_urls : [];
    const photos = photoValues.map((photo) => String(photo));
    for (let index = 0; index < photos.length; index += 1) {
      const stored = photos[index] ?? "";
      const objectPath = canonicalMaintenancePhotoKey(stored);
      const decision = decideMaintenancePhotoExport({
        objectPath,
        organizationId,
        referencedByOtherOrganization: objectPath !== null && contestedKeys.has(objectPath)
      });
      if (decision.action === "reject") {
        throw new MaintenancePhotoPathError("MAINTENANCE_PHOTO_OUTSIDE_ORG");
      }
      if (decision.action === "withhold") {
        withheldPhotos.push({
          requestId: String(request.id),
          index,
          reason: decision.reason
        });
        continue;
      }
      files.push({
        id: `${request.id}:${index}`,
        bucket: MAINTENANCE_PHOTOS_BUCKET,
        objectPath: decision.objectPath,
        zipPath: `files/maintenance/${request.id}-${index}`
      });
    }
  }
  assertExportCount("files", files.length, PORTABILITY_LIMITS.files);

  return {
    manifest: {
      organizationId,
      propertyIds,
      properties: properties.rows,
      units: units.rows,
      tenants: tenants.rows,
      leases: leases.rows,
      invoices: invoices.rows,
      payments: payments.rows,
      ledgerEntries: ledger.rows,
      documents: documents.rows.map((row) => ({
        id: row.id,
        fileName: row.file_name,
        mimeType: row.mime_type,
        attachmentType: row.attachment_type,
        attachmentId: row.attachment_id
      })),
      maintenance: maintenance.rows.map((row) => ({
        id: row.id,
        unitId: row.unit_id,
        tenantId: row.tenant_id,
        status: row.status,
        title: row.title,
        photoCount: Array.isArray(row.photo_urls) ? row.photo_urls.length : 0
      })),
      files: files.map((file) => ({ id: file.id, path: file.zipPath })),
      withheldPhotos,
      withheldDocuments
    },
    files
  };
}

