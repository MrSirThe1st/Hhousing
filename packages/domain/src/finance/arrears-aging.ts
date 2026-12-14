/**
 * NHO-35: invoice arrears aging buckets for collections.
 * Money from issued/partial invoice remaining balance (total - amountPaid).
 * Days overdue measured from due_date vs as-of date.
 */
export type ArrearsAgingBucketKey = "0_30" | "31_60" | "61_90" | "90_plus";

export interface ArrearsAgingInvoiceInput {
  dueDate: string;
  remainingAmount: number;
  currencyCode: string;
}

export interface ArrearsAgingCurrencyTotal {
  currencyCode: string;
  amount: number;
}

export interface ArrearsAgingBucket {
  key: ArrearsAgingBucketKey;
  label: string;
  invoiceCount: number;
  totalsByCurrency: ArrearsAgingCurrencyTotal[];
}

export interface ArrearsAgingResult {
  asOfDate: string;
  buckets: ArrearsAgingBucket[];
  totalInvoiceCount: number;
  totalsByCurrency: ArrearsAgingCurrencyTotal[];
}

const BUCKET_DEFS: Array<{
  key: ArrearsAgingBucketKey;
  label: string;
  minDays: number;
  maxDays: number | null;
}> = [
  { key: "0_30", label: "0–30 days", minDays: 0, maxDays: 30 },
  { key: "31_60", label: "31–60 days", minDays: 31, maxDays: 60 },
  { key: "61_90", label: "61–90 days", minDays: 61, maxDays: 90 },
  { key: "90_plus", label: "90+ days", minDays: 91, maxDays: null }
];

function roundCurrencyAmount(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

function parseIsoDateUtc(isoDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error("INVALID_AS_OF_DATE");
  }
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** Whole calendar days overdue: asOf - dueDate (0 when due today or in the future). */
export function daysOverdue(dueDate: string, asOfDate: string): number {
  const dueMs = parseIsoDateUtc(dueDate);
  const asOfMs = parseIsoDateUtc(asOfDate);
  const diffDays = Math.floor((asOfMs - dueMs) / (24 * 60 * 60 * 1000));
  return Math.max(0, diffDays);
}

function bucketKeyForDays(days: number): ArrearsAgingBucketKey {
  if (days <= 30) return "0_30";
  if (days <= 60) return "31_60";
  if (days <= 90) return "61_90";
  return "90_plus";
}

function addCurrencyTotal(
  totals: Map<string, number>,
  currencyCode: string,
  amount: number
): void {
  const code = currencyCode.trim().toUpperCase();
  totals.set(code, roundCurrencyAmount((totals.get(code) ?? 0) + amount));
}

function mapToCurrencyTotals(totals: Map<string, number>): ArrearsAgingCurrencyTotal[] {
  return [...totals.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currencyCode, amount]) => ({ currencyCode, amount }));
}

/**
 * Buckets open invoice balances by days past due.
 * Ignores non-positive remaining amounts. Callers should pass issued/partial only.
 */
export function computeArrearsAging(
  invoices: readonly ArrearsAgingInvoiceInput[],
  asOfDate: string
): ArrearsAgingResult {
  parseIsoDateUtc(asOfDate);

  const bucketMaps = new Map<
    ArrearsAgingBucketKey,
    { count: number; totals: Map<string, number> }
  >();
  for (const def of BUCKET_DEFS) {
    bucketMaps.set(def.key, { count: 0, totals: new Map() });
  }

  const overallTotals = new Map<string, number>();
  let totalInvoiceCount = 0;

  for (const invoice of invoices) {
    if (!Number.isFinite(invoice.remainingAmount) || invoice.remainingAmount <= 0) {
      continue;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(invoice.dueDate)) {
      continue;
    }

    const days = daysOverdue(invoice.dueDate, asOfDate);
    // Not yet due — exclude from arrears aging.
    if (parseIsoDateUtc(invoice.dueDate) > parseIsoDateUtc(asOfDate)) {
      continue;
    }

    const key = bucketKeyForDays(days);
    const bucket = bucketMaps.get(key);
    if (!bucket) continue;

    bucket.count += 1;
    addCurrencyTotal(bucket.totals, invoice.currencyCode, invoice.remainingAmount);
    addCurrencyTotal(overallTotals, invoice.currencyCode, invoice.remainingAmount);
    totalInvoiceCount += 1;
  }

  const buckets: ArrearsAgingBucket[] = BUCKET_DEFS.map((def) => {
    const state = bucketMaps.get(def.key)!;
    return {
      key: def.key,
      label: def.label,
      invoiceCount: state.count,
      totalsByCurrency: mapToCurrencyTotals(state.totals)
    };
  });

  return {
    asOfDate,
    buckets,
    totalInvoiceCount,
    totalsByCurrency: mapToCurrencyTotals(overallTotals)
  };
}
