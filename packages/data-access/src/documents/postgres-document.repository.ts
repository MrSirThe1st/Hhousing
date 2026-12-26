import { Pool, type QueryResultRow } from "pg";
import { getSharedPool } from "../pg-pool";
import type { Document, DocumentVersion } from "@hhousing/domain";
import type { ListDocumentsFilter } from "@hhousing/api-contracts";
import { readDatabaseEnv, type DatabaseEnvSource } from "../database/database-env";
import type {
  CreateDocumentRecordInput,
  DocumentWorkspaceRepository
} from "./document-record.types";

interface DocumentRow extends QueryResultRow {
  id: string;
  organization_id: string;
  file_name: string;
  file_url: string;
  file_size: number | string;
  mime_type: string;
  document_type: "lease_agreement" | "receipt" | "notice" | "id" | "contract" | "other";
  attachment_type: "property" | "unit" | "tenant" | "lease" | "owner" | null;
  attachment_id: string | null;
  uploaded_by: string;
  created_at: Date | string;
  title?: string | null;
  description?: string | null;
  expires_on?: Date | string | null;
  archived_at?: Date | string | null;
  version_number?: number;
  version_uploaded_at?: Date | string | null;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function dateOnly(value: Date | string): string {
  if (typeof value === "string") return value.slice(0, 10);
  return [value.getFullYear(), String(value.getMonth() + 1).padStart(2, "0"), String(value.getDate()).padStart(2, "0")].join("-");
}

function toNumber(value: string | number): number {
  return typeof value === "number" ? value : Number(value);
}

function mapDocument(row: DocumentRow): Document {
  return {
    id: row.id,
    organizationId: row.organization_id,
    fileName: row.file_name,
    title: row.title ?? null,
    description: row.description ?? null,
    expiresOn: row.expires_on ? dateOnly(row.expires_on) : null,
    archivedAtIso: row.archived_at ? toIso(row.archived_at) : null,
    versionNumber: row.version_number ?? 1,
    versionUploadedAtIso: row.version_uploaded_at ? toIso(row.version_uploaded_at) : null,
    fileUrl: row.file_url,
    fileSize: toNumber(row.file_size),
    mimeType: row.mime_type,
    documentType: row.document_type,
    attachmentType: row.attachment_type,
    attachmentId: row.attachment_id,
    uploadedBy: row.uploaded_by,
    createdAtIso: toIso(row.created_at)
  };
}

const versionColumns = `version_number as "versionNumber", file_name as "fileName", file_size as "fileSize",
  file_url as "fileUrl", mime_type as "mimeType", attachment_type as "attachmentType",
  attachment_id as "attachmentId", uploaded_at as "uploadedAtIso"`;

function mapVersion(row: DocumentVersion): DocumentVersion {
  return { ...row, fileSize: toNumber(row.fileSize), uploadedAtIso: toIso(row.uploadedAtIso) };
}

export interface DocumentQueryable {
  query<Row extends QueryResultRow>(
    text: string,
    values?: readonly unknown[]
  ): Promise<{ rows: Row[] }>;
}


export function createPostgresDocumentRepository(
  client: DocumentQueryable
): DocumentWorkspaceRepository {
  return {
    async createDocument(input: CreateDocumentRecordInput): Promise<Document> {
      const hasMetadata = input.title !== undefined || input.description !== undefined || input.expiresOn !== undefined;
      const result = await client.query<DocumentRow>(
        `insert into documents (
          id, organization_id, file_name, file_url, file_size,
          mime_type, document_type, attachment_type, attachment_id, uploaded_by
          ${hasMetadata ? ", title, description, expires_on" : ""}
        ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10${hasMetadata ? ", $11, $12, $13::date" : ""})
        returning *`,
        [
          input.id,
          input.organizationId,
          input.fileName,
          input.fileUrl,
          input.fileSize,
          input.mimeType,
          input.documentType,
          input.attachmentType ?? null,
          input.attachmentId ?? null,
          input.uploadedBy,
          ...(hasMetadata ? [input.title ?? null, input.description ?? null, input.expiresOn ?? null] : [])
        ]
      );
      return mapDocument(result.rows[0]);
    },

    async listDocuments(filter: ListDocumentsFilter): Promise<Document[]> {
      const conditions: string[] = ["organization_id = $1"];
      const values: unknown[] = [filter.organizationId];
      let paramIndex = 2;

      if (filter.attachmentType) {
        conditions.push(`attachment_type = $${paramIndex}`);
        values.push(filter.attachmentType);
        paramIndex++;
      }

      if (filter.attachmentId) {
        conditions.push(`attachment_id = $${paramIndex}`);
        values.push(filter.attachmentId);
        paramIndex++;
      }

      if (filter.documentType) {
        conditions.push(`document_type = $${paramIndex}`);
        values.push(filter.documentType);
        paramIndex++;
      }

      const result = await client.query<DocumentRow>(
        `select * from documents
         where ${conditions.join(" and ")}
         order by created_at desc`,
        values
      );

      return result.rows.map(mapDocument).filter((document) => filter.includeArchived || !document.archivedAtIso);
    },

    async getDocumentById(documentId: string, organizationId: string): Promise<Document | null> {
      const result = await client.query<DocumentRow>(
        `select * from documents
         where id = $1 and organization_id = $2`,
        [documentId, organizationId]
      );

      return result.rows[0] ? mapDocument(result.rows[0]) : null;
    },

    async deleteDocument(documentId, organizationId): Promise<void> {
      await client.query(
        `update documents set archived_at = coalesce(archived_at, now())
         where id = $1 and organization_id = $2`,
        [documentId, organizationId]
      );
    },

    async updateDocument(current, change) {
      const values = [
        current.id, current.organizationId, current.attachmentType, current.attachmentId,
        current.versionNumber ?? 1, current.archivedAtIso ?? null
      ];
      const guard = `id = $1 and organization_id = $2
        and attachment_type is not distinct from $3::text and attachment_id is not distinct from $4::text
        and version_number = $5 and archived_at is not distinct from $6::timestamptz`;
      let rows: DocumentRow[];
      if (change.action === "edit") {
        const { title, description, expiresOn, documentType, attachmentType, attachmentId } = change.metadata;
        ({ rows } = await client.query<DocumentRow>(
          `update documents set title=$7, description=$8, expires_on=$9::date, document_type=$10,
           attachment_type=$11, attachment_id=$12 where ${guard} returning *`,
          [...values, title, description, expiresOn, documentType, attachmentType, attachmentId]
        ));
      } else if (change.action === "version") {
        const { fileName, fileUrl, fileSize, mimeType } = change.file;
        ({ rows } = await client.query<DocumentRow>(
          `with prior as (
             select * from documents where ${guard} and archived_at is null and file_url <> $8 for update
           ), updated as (
             update documents d set file_name=$7, file_url=$8, file_size=$9, mime_type=$10,
               version_number=d.version_number+1, version_uploaded_at=now()
             from prior p where d.organization_id=p.organization_id and d.id=p.id returning d.*
           ), stored as (
             insert into document_versions (organization_id, document_id, version_number, file_name,
               file_url, file_size, mime_type, attachment_type, attachment_id, uploaded_at)
             select p.organization_id, p.id, p.version_number, p.file_name, p.file_url, p.file_size,
               p.mime_type, p.attachment_type, p.attachment_id, coalesce(p.version_uploaded_at,p.created_at)
             from prior p join updated u on u.id=p.id and u.organization_id=p.organization_id
             returning version_number
           )
           select u.* from updated u join stored s on u.version_number=s.version_number+1`,
          [...values, fileName, fileUrl, fileSize, mimeType]
        ));
      } else {
        ({ rows } = await client.query<DocumentRow>(
          `update documents set archived_at=${change.action === "archive" ? "coalesce(archived_at, now())" : "null"}
           where ${guard} returning *`, values
        ));
      }
      return rows[0] ? mapDocument(rows[0]) : null;
    },

    async listDocumentVersions(documentId, organizationId) {
      const { rows } = await client.query<DocumentVersion & QueryResultRow>(
        `select ${versionColumns} from document_versions
         where organization_id=$1 and document_id=$2 order by version_number desc`, [organizationId, documentId]
      );
      return rows.map(mapVersion);
    },

    async getDocumentVersion(documentId, organizationId, version) {
      const { rows } = await client.query<DocumentVersion & QueryResultRow>(
        `select ${versionColumns} from document_versions
         where organization_id=$1 and document_id=$2 and version_number=$3`, [organizationId, documentId, version]
      );
      return rows[0] ? mapVersion(rows[0]) : null;
    }
  };
}

export function createDocumentRepositoryFromEnv(env: DatabaseEnvSource): DocumentWorkspaceRepository {
  const envResult = readDatabaseEnv(env);
  if (!envResult.success) {
    throw new Error(envResult.error);
  }
  const pool = getSharedPool(envResult.data.connectionString);
  return createPostgresDocumentRepository(pool);
}
