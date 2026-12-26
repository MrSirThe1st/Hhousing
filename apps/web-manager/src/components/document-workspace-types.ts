import type { DocumentAttachmentType, DocumentType } from "@hhousing/domain";

export const DOCUMENT_CATEGORIES: Record<DocumentType, string> = {
  lease_agreement: "Contrat de bail",
  receipt: "Reçu",
  notice: "Avis",
  id: "Pièce d’identité",
  contract: "Contrat",
  other: "Autre"
};

export const DOCUMENT_ASSOCIATIONS: Record<DocumentAttachmentType, string> = {
  property: "Bien", unit: "Logement", tenant: "Locataire", lease: "Contrat de bail", owner: "Propriétaire"
};

export type DocumentAssociation = {
  type: DocumentAttachmentType;
  id: string;
  label: string;
  description?: string;
};

export type DocumentRecipient = { id: string; label: string; description?: string };
