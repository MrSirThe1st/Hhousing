import type { Document, DocumentType, DocumentAttachmentType, DocumentVersion } from "@hhousing/domain";
import type { ListDocumentsFilter } from "@hhousing/api-contracts";

export interface CreateDocumentRecordInput {
  id: string;
  organizationId: string;
  fileName: string;
  title?: string;
  description?: string;
  expiresOn?: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  documentType: DocumentType;
  attachmentType: DocumentAttachmentType | null;
  attachmentId: string | null;
  uploadedBy: string;
}

export interface DocumentRepository {
  createDocument(input: CreateDocumentRecordInput): Promise<Document>;
  listDocuments(filter: ListDocumentsFilter): Promise<Document[]>;
  getDocumentById(documentId: string, organizationId: string): Promise<Document | null>;
  deleteDocument(documentId: string, organizationId: string): Promise<void>;
}


type Attachment = Pick<Document, "attachmentType" | "attachmentId">;
export type DocumentMetadataUpdate = Attachment & {
  title: string;
  description: string | null;
  expiresOn: string | null;
  documentType: DocumentType;
};

export type DocumentWorkspaceChange =
  | { action: "edit"; metadata: DocumentMetadataUpdate }
  | { action: "archive" | "restore" }
  | { action: "version"; file: Pick<Document, "fileName" | "fileUrl" | "fileSize" | "mimeType"> };

export interface DocumentWorkspaceRepository extends DocumentRepository {
  updateDocument(current: Document, change: DocumentWorkspaceChange): Promise<Document | null>;
  listDocumentVersions(documentId: string, organizationId: string): Promise<DocumentVersion[]>;
  getDocumentVersion(documentId: string, organizationId: string, version: number): Promise<DocumentVersion | null>;
}
