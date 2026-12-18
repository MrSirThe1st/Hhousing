import { buildStoredZip } from "./stored-zip";

export const PORTABILITY_LIMITS = {
  properties: 2000,
  units: 5000,
  tenants: 5000,
  leases: 5000,
  invoices: 10000,
  payments: 10000,
  ledgerEntries: 20000,
  documents: 2000,
  maintenance: 2000,
  files: 500,
  bytes: 40 * 1024 * 1024
} as const;

export class ExportLimitError extends Error {
  constructor(readonly entity: string, readonly cap: number, readonly found: number) {
    super(`EXPORT_LIMIT:${entity}:${found}>${cap}`);
  }
}

export interface PortabilityFile {
  id: string;
  path: string;
  bytes: Uint8Array;
}

export function buildPortabilityZip(input: {
  manifest: unknown;
  files: readonly PortabilityFile[];
}): Uint8Array {
  if (input.files.length > PORTABILITY_LIMITS.files) {
    throw new ExportLimitError("files", PORTABILITY_LIMITS.files, input.files.length);
  }
  const fileBytes = input.files.reduce((sum, file) => sum + file.bytes.byteLength, 0);
  const manifestBytes = new TextEncoder().encode(JSON.stringify(input.manifest, null, 2));
  if (fileBytes + manifestBytes.byteLength > PORTABILITY_LIMITS.bytes) {
    throw new ExportLimitError("bytes", PORTABILITY_LIMITS.bytes, fileBytes + manifestBytes.byteLength);
  }
  return buildStoredZip([
    { path: "manifest.json", data: manifestBytes },
    ...input.files.map((file) => ({ path: file.path, data: file.bytes }))
  ]);
}

export class MaintenancePhotoPathError extends Error {
  constructor(readonly code: "MAINTENANCE_PHOTO_OUTSIDE_ORG") {
    super(code);
  }
}

export function assertExportCount(entity: string, found: number, cap: number): void {
  if (found > cap) {
    throw new ExportLimitError(entity, cap, found);
  }
}
