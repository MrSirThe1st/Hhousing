export type DocumentType = "lease_agreement" | "receipt" | "notice" | "id" | "contract" | "other";

export type DocumentAttachmentType = "property" | "unit" | "tenant" | "lease" | "owner";

export interface Document {
  id: string;
  organizationId: string;
  fileName: string;
  title?: string | null;
  description?: string | null;
  expiresOn?: string | null;
  archivedAtIso?: string | null;
  versionNumber?: number;
  versionUploadedAtIso?: string | null;
  fileUrl: string;
  fileSize: number; // bytes
  mimeType: string;
  documentType: DocumentType;
  attachmentType: DocumentAttachmentType | null;
  attachmentId: string | null; // property/unit/tenant/lease/owner id
  uploadedBy: string; // user id
  createdAtIso: string;
}


export interface DocumentVersion {
  versionNumber: number;
  fileName: string;
  fileSize: number;
  fileUrl: string;
  mimeType: string;
  attachmentType: DocumentAttachmentType | null;
  attachmentId: string | null;
  uploadedAtIso: string;
}
