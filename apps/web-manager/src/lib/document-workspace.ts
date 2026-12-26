import type { Document } from "@hhousing/domain";

export type DocumentExpiry = "valid" | "soon" | "expired";

export function getDocumentExpiry(expiresOn: string | null | undefined, now = new Date()): DocumentExpiry {
  if (!expiresOn) return "valid";
  const today = now.toISOString().slice(0, 10);
  if (expiresOn < today) return "expired";
  const soon = new Date(now);
  soon.setUTCDate(soon.getUTCDate() + 30);
  return expiresOn <= soon.toISOString().slice(0, 10) ? "soon" : "valid";
}

export function documentTitle(document: Pick<Document, "title" | "fileName">): string {
  return document.title || document.fileName;
}

/** Accept only opaque storage keys produced by the workspace uploader. */
export function isWorkspaceDocumentKey(key: string, organizationId: string, documentId: string): boolean {
  const prefix = `${organizationId}/workspace/${documentId}/`;
  return key.startsWith(prefix) && /^[a-f0-9-]{36}\/[A-Za-z0-9][A-Za-z0-9._-]*$/i.test(key.slice(prefix.length));
}
