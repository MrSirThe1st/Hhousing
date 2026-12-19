export const FINANCE_EXPORT_PAGE_LIMIT = 50;
export const FINANCE_EXPORT_MAX_PAGES = 20;
export const FINANCE_EXPORT_MAX_ROWS = FINANCE_EXPORT_PAGE_LIMIT * FINANCE_EXPORT_MAX_PAGES;

export class FinanceExportCapError extends Error {
  readonly code = "EXPORT_CAP_EXCEEDED";

  constructor(section: string) {
    super(
      `L'export ${section} dépasse ${FINANCE_EXPORT_MAX_ROWS} lignes. Réduisez la période ou le périmètre.`
    );
    this.name = "FinanceExportCapError";
  }
}
