import type { LeaseChargeFrequency, LeaseChargeType } from "../entities/lease-charge.types";

/** Line types aligned with invoice_line_items.line_type (migration 0073). */
export type PeriodInvoiceLineType =
  | "rent"
  | "prorated_rent"
  | "fee"
  | "penalty"
  | "damage"
  | "cleaning"
  | "deposit"
  | "other";

export interface PeriodInvoiceChargeTemplateInput {
  id: string;
  label: string;
  chargeType: LeaseChargeType;
  amount: number;
  currencyCode: string;
  frequency: LeaseChargeFrequency;
  startDate: string;
  endDate: string | null;
}

export interface BuildPeriodInvoiceDraftInput {
  monthlyRent: number;
  currencyCode: string;
  dueDay: number;
  /** Billing period YYYY-MM. */
  period: string;
  chargeTemplates?: readonly PeriodInvoiceChargeTemplateInput[];
}

export interface PeriodInvoiceDraftLine {
  lineType: PeriodInvoiceLineType;
  description: string;
  amount: number;
  currencyCode: string;
  sourceLeaseChargeTemplateId: string | null;
  sortOrder: number;
}

export interface PeriodInvoiceDraft {
  period: string;
  currencyCode: string;
  dueDate: string;
  lines: PeriodInvoiceDraftLine[];
  totalAmount: number;
}

function roundCurrencyAmount(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

function parsePeriod(period: string): { year: number; monthIndex: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) {
    throw new Error("INVALID_PERIOD");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error("INVALID_PERIOD");
  }
  return { year, monthIndex: month - 1 };
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return new Date(Date.UTC(year, monthIndex, day)).toISOString().slice(0, 10);
}

function periodMonthIndex(year: number, monthIndex: number): number {
  return year * 12 + (monthIndex + 1);
}

function parseIsoDateParts(isoDate: string): { year: number; monthIndex: number; day: number } {
  const [yearText, monthText, dayText] = isoDate.split("-");
  return {
    year: Number(yearText),
    monthIndex: Number(monthText) - 1,
    day: Number(dayText)
  };
}

function formatPeriodLabel(period: string): string {
  const { year, monthIndex } = parsePeriod(period);
  const month = String(monthIndex + 1).padStart(2, "0");
  return `${month}/${year}`;
}

function mapChargeTypeToLineType(chargeType: LeaseChargeType): PeriodInvoiceLineType {
  switch (chargeType) {
    case "rent":
      return "rent";
    case "prorated_rent":
      return "prorated_rent";
    case "fee":
      return "fee";
    case "deposit":
      return "deposit";
    case "other":
      return "other";
  }
}

function templateAppliesToPeriod(
  template: PeriodInvoiceChargeTemplateInput,
  period: string
): boolean {
  if (template.frequency === "one_time") {
    return false;
  }

  const { year, monthIndex } = parsePeriod(period);
  const periodStart = toIsoDate(year, monthIndex, 1);
  const periodEnd = toIsoDate(year, monthIndex, daysInMonth(year, monthIndex));

  if (template.startDate > periodEnd) {
    return false;
  }
  if (template.endDate !== null && template.endDate < periodStart) {
    return false;
  }

  if (template.frequency === "monthly") {
    return true;
  }

  const start = parseIsoDateParts(template.startDate);
  const startMonthIndex = periodMonthIndex(start.year, start.monthIndex);
  const targetMonthIndex = periodMonthIndex(year, monthIndex);
  const delta = targetMonthIndex - startMonthIndex;
  if (delta < 0) {
    return false;
  }

  if (template.frequency === "quarterly") {
    return delta % 3 === 0;
  }

  if (template.frequency === "annually") {
    return delta % 12 === 0;
  }

  return false;
}

/**
 * Builds a period invoice draft from lease rent + recurring charge templates.
 * one_time templates are skipped; monthly/quarterly/annually apply by schedule.
 */
export function buildPeriodInvoiceDraft(input: BuildPeriodInvoiceDraftInput): PeriodInvoiceDraft {
  const { year, monthIndex } = parsePeriod(input.period);
  if (!Number.isFinite(input.monthlyRent) || input.monthlyRent < 0) {
    throw new Error("INVALID_MONTHLY_RENT");
  }
  if (!Number.isInteger(input.dueDay) || input.dueDay < 1 || input.dueDay > 31) {
    throw new Error("INVALID_DUE_DAY");
  }

  const lastDay = daysInMonth(year, monthIndex);
  const dueDay = Math.min(input.dueDay, lastDay);
  const dueDate = toIsoDate(year, monthIndex, dueDay);
  const currencyCode = input.currencyCode.trim().toUpperCase();
  const periodLabel = formatPeriodLabel(input.period);

  const lines: PeriodInvoiceDraftLine[] = [
    {
      lineType: "rent",
      description: `Loyer ${periodLabel}`,
      amount: roundCurrencyAmount(input.monthlyRent),
      currencyCode,
      sourceLeaseChargeTemplateId: null,
      sortOrder: 0
    }
  ];

  const templates = input.chargeTemplates ?? [];
  let sortOrder = 1;
  for (const template of templates) {
    if (!templateAppliesToPeriod(template, input.period)) {
      continue;
    }
    if (template.currencyCode.trim().toUpperCase() !== currencyCode) {
      continue;
    }
    if (!Number.isFinite(template.amount) || template.amount < 0) {
      continue;
    }

    lines.push({
      lineType: mapChargeTypeToLineType(template.chargeType),
      description: template.label,
      amount: roundCurrencyAmount(template.amount),
      currencyCode,
      sourceLeaseChargeTemplateId: template.id,
      sortOrder
    });
    sortOrder += 1;
  }

  const totalAmount = roundCurrencyAmount(
    lines.reduce((sum, line) => sum + line.amount, 0)
  );

  return {
    period: input.period,
    currencyCode,
    dueDate,
    lines,
    totalAmount
  };
}
