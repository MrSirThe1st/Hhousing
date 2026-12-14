#!/usr/bin/env node
/**
 * Historical payments/expenses → finance_ledger_entries backfill.
 *
 * Usage:
 *   node apps/web-manager/scripts/finance-ledger-backfill.mjs --dry-run
 *   node apps/web-manager/scripts/finance-ledger-backfill.mjs --apply
 *
 * Rules (finance-controls):
 * - Deposit never posts as charge/revenue
 * - Amounts/dates/currency copied from ops only (no invented data)
 * - Idempotent via source_type/source_id + 0071 unique index
 * - Cancelled payments skipped
 * - Pending deposits skipped until paid
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createHash, randomUUID } from "crypto";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../../..");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, "utf8").split("\n")) {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (!match) continue;
    let value = match[2] ?? "";
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[match[1]]) process.env[match[1]] = value;
  }
}

loadEnvFile(path.join(root, ".env"));
loadEnvFile(path.join(root, "apps/web-manager/.env.local"));

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run") || !args.has("--apply");
const apply = args.has("--apply");

if (apply && dryRun && !args.has("--dry-run")) {
  // --apply alone means apply
}

function isoDate(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function publicId(prefix) {
  return `${prefix}_${randomUUID().replace(/-/g, "")}`;
}

function mapChargeCategory(paymentKind) {
  switch (paymentKind) {
    case "rent":
      return "rent_charge";
    case "prorated_rent":
      return "prorated_rent_charge";
    case "fee":
    case "other":
      return "fee_charge";
    default:
      return null;
  }
}

/** @returns {Array<object>} */
function plannedPostsForPayment(row) {
  const posts = [];
  if (row.status === "cancelled") return posts;

  if (row.payment_kind === "deposit") {
    if (row.status === "paid") {
      posts.push({
        organizationId: row.organization_id,
        leaseId: row.lease_id,
        tenantId: row.tenant_id,
        paymentId: row.id,
        sourceType: "payment",
        sourceId: `${row.id}:deposit_received`,
        entryType: "liability_movement",
        categoryCode: "deposit_received",
        accountCode: "deposit_liability",
        direction: "credit",
        amount: Number(row.amount),
        currencyCode: row.currency_code,
        effectiveDate: isoDate(row.paid_date ?? row.due_date)
      });
    }
    return posts;
  }

  const category = mapChargeCategory(row.payment_kind);
  if (!category) {
    throw new Error(`Unsupported payment_kind for backfill: ${row.payment_kind} (${row.id})`);
  }

  posts.push({
    organizationId: row.organization_id,
    leaseId: row.lease_id,
    tenantId: row.tenant_id,
    paymentId: row.id,
    sourceType: "payment",
    sourceId: `${row.id}:charge`,
    entryType: "charge",
    categoryCode: category,
    accountCode: "tenant_receivable",
    direction: "debit",
    amount: Number(row.amount),
    currencyCode: row.currency_code,
    effectiveDate: isoDate(row.due_date)
  });

  if (row.status === "paid") {
    posts.push({
      organizationId: row.organization_id,
      leaseId: row.lease_id,
      tenantId: row.tenant_id,
      paymentId: row.id,
      sourceType: "payment",
      sourceId: `${row.id}:payment`,
      entryType: "payment",
      categoryCode: "tenant_payment",
      accountCode: "tenant_receivable",
      direction: "credit",
      amount: Number(row.amount),
      currencyCode: row.currency_code,
      effectiveDate: isoDate(row.paid_date ?? row.due_date)
    });
  }

  return posts;
}

function plannedPostsForExpense(row) {
  return [
    {
      organizationId: row.organization_id,
      leaseId: null,
      tenantId: null,
      paymentId: null,
      sourceType: "expense",
      sourceId: row.id,
      entryType: "charge",
      categoryCode: "operating_expense_charge",
      accountCode: "operating_expense",
      direction: "debit",
      amount: Number(row.amount),
      currencyCode: row.currency_code,
      effectiveDate: isoDate(row.expense_date),
      reasonText: row.title
    }
  ];
}

function plannedPostsForMoveOut(row) {
  const refund = Number(row.deposit_refund_amount ?? 0);
  if (!(refund > 0)) return [];
  return [
    {
      organizationId: row.organization_id,
      leaseId: row.lease_id,
      tenantId: row.tenant_id,
      paymentId: null,
      sourceType: "move_out",
      sourceId: `${row.id}:deposit_refund`,
      entryType: "liability_movement",
      categoryCode: "deposit_refund",
      accountCode: "deposit_liability",
      direction: "debit",
      amount: refund,
      currencyCode: row.currency_code || "USD",
      effectiveDate: isoDate(row.departure_effective_date ?? row.move_out_date)
    }
  ];
}

async function insertPost(client, post) {
  const result = await client.query(
    `insert into finance_ledger_entries (
       public_id, organization_id, lease_id, tenant_id, payment_id,
       source_type, source_id, entry_type, category_code, account_code,
       direction, amount, currency_code, effective_date, status,
       reason_code, reason_text, created_by_user_id
     )
     values (
       $1,$2,$3,$4,$5,
       $6,$7,$8,$9,$10,
       $11,$12,$13,$14::date,'posted',
       null,$15,'backfill'
     )
     on conflict do nothing
     returning ledger_event_id`,
    [
      publicId("fle"),
      post.organizationId,
      post.leaseId,
      post.tenantId,
      post.paymentId,
      post.sourceType,
      post.sourceId,
      post.entryType,
      post.categoryCode,
      post.accountCode,
      post.direction,
      post.amount,
      post.currencyCode,
      post.effectiveDate,
      post.reasonText ?? null
    ]
  );
  // Partial unique index — ON CONFLICT requires constraint inference; use explicit check.
  return result;
}

async function insertPostIdempotent(client, post) {
  const existing = await client.query(
    `select ledger_event_id
     from finance_ledger_entries
     where organization_id = $1
       and source_type = $2
       and source_id = $3
       and entry_type = $4
       and category_code = $5
       and status = 'posted'
     limit 1`,
    [post.organizationId, post.sourceType, post.sourceId, post.entryType, post.categoryCode]
  );
  if (existing.rows[0]) {
    return { inserted: false, ledgerEventId: Number(existing.rows[0].ledger_event_id) };
  }

  const result = await client.query(
    `insert into finance_ledger_entries (
       public_id, organization_id, lease_id, tenant_id, payment_id,
       source_type, source_id, entry_type, category_code, account_code,
       direction, amount, currency_code, effective_date, status,
       reason_code, reason_text, created_by_user_id
     )
     values (
       $1,$2,$3,$4,$5,
       $6,$7,$8,$9,$10,
       $11,$12,$13,$14::date,'posted',
       null,$15,'backfill'
     )
     returning ledger_event_id`,
    [
      publicId("fle"),
      post.organizationId,
      post.leaseId,
      post.tenantId,
      post.paymentId,
      post.sourceType,
      post.sourceId,
      post.entryType,
      post.categoryCode,
      post.accountCode,
      post.direction,
      post.amount,
      post.currencyCode,
      post.effectiveDate,
      post.reasonText ?? null
    ]
  );
  return { inserted: true, ledgerEventId: Number(result.rows[0].ledger_event_id) };
}

function summarize(posts) {
  const by = new Map();
  for (const post of posts) {
    const key = `${post.entryType}|${post.categoryCode}|${post.currencyCode}`;
    const cur = by.get(key) ?? { count: 0, amount: 0 };
    cur.count += 1;
    cur.amount += post.amount;
    by.set(key, cur);
  }
  return [...by.entries()]
    .map(([key, v]) => {
      const [entryType, categoryCode, currencyCode] = key.split("|");
      return {
        entryType,
        categoryCode,
        currencyCode,
        count: v.count,
        amount: Math.round((v.amount + Number.EPSILON) * 100) / 100
      };
    })
    .sort((a, b) => a.categoryCode.localeCompare(b.categoryCode) || a.currencyCode.localeCompare(b.currencyCode));
}

function hashPlan(posts) {
  const canonical = posts
    .map((p) =>
      [
        p.organizationId,
        p.sourceType,
        p.sourceId,
        p.entryType,
        p.categoryCode,
        p.amount,
        p.currencyCode,
        p.effectiveDate
      ].join("|")
    )
    .sort()
    .join("\n");
  return createHash("sha256").update(canonical).digest("hex");
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false }
});

await client.connect();

try {
  const baseline = await client.query(`
    select
      (select count(*)::int from finance_ledger_entries) as ledger_rows,
      (select count(*)::int from payments) as payment_rows,
      (select count(*)::int from expenses) as expense_rows,
      (select count(*)::int from move_outs where status in ('completed','closed') and coalesce(deposit_refund_amount,0) > 0) as move_out_refunds
  `);
  console.log("Baseline:", baseline.rows[0]);

  if (Number(baseline.rows[0].ledger_rows) > 0 && apply) {
    console.warn(
      `WARNING: ledger already has ${baseline.rows[0].ledger_rows} rows. Apply remains idempotent by source keys.`
    );
  }

  const payments = await client.query(`
    select id, organization_id, lease_id, tenant_id, amount, currency_code,
           due_date, paid_date, status, payment_kind
    from payments
    order by organization_id, created_at, id
  `);
  const expenses = await client.query(`
    select id, organization_id, amount, currency_code, expense_date, title
    from expenses
    order by organization_id, created_at, id
  `);
  const moveOuts = await client.query(`
    select mo.id, mo.organization_id, mo.lease_id, l.tenant_id,
           mo.deposit_refund_amount, mo.currency_code,
           mo.departure_effective_date, mo.move_out_date, mo.status
    from move_outs mo
    join leases l on l.id = mo.lease_id
    where mo.status in ('completed', 'closed')
      and coalesce(mo.deposit_refund_amount, 0) > 0
    order by mo.organization_id, mo.id
  `);

  /** @type {object[]} */
  const planned = [];
  let skippedCancelled = 0;
  let skippedPendingDeposit = 0;

  for (const row of payments.rows) {
    if (row.status === "cancelled") {
      skippedCancelled += 1;
      continue;
    }
    if (row.payment_kind === "deposit" && row.status !== "paid") {
      skippedPendingDeposit += 1;
      continue;
    }
    // Safety: never allow deposit → charge mapping
    const posts = plannedPostsForPayment(row);
    for (const post of posts) {
      if (row.payment_kind === "deposit" && post.entryType !== "liability_movement") {
        throw new Error(`STOP: deposit mapped to non-liability for ${row.id}`);
      }
      if (!(post.amount > 0)) {
        throw new Error(`STOP: non-positive amount for ${post.sourceId}`);
      }
      planned.push(post);
    }
  }

  for (const row of expenses.rows) {
    planned.push(...plannedPostsForExpense(row));
  }
  for (const row of moveOuts.rows) {
    planned.push(...plannedPostsForMoveOut(row));
  }

  const summary = summarize(planned);
  const planHash = hashPlan(planned);

  console.log(
    JSON.stringify(
      {
        mode: apply ? "apply" : "dry-run",
        plannedPosts: planned.length,
        skippedCancelled,
        skippedPendingDeposit,
        planHash,
        summary
      },
      null,
      2
    )
  );

  // Validation vs ops aggregates (collected revenue / deposits / expenses)
  const opsPaidNonDeposit = await client.query(`
    select currency_code, coalesce(sum(amount),0)::float8 as amount, count(*)::int as n
    from payments
    where status = 'paid' and payment_kind <> 'deposit'
    group by currency_code order by currency_code
  `);
  const opsPaidDeposit = await client.query(`
    select currency_code, coalesce(sum(amount),0)::float8 as amount, count(*)::int as n
    from payments
    where status = 'paid' and payment_kind = 'deposit'
    group by currency_code order by currency_code
  `);
  const opsExpenses = await client.query(`
    select currency_code, coalesce(sum(amount),0)::float8 as amount, count(*)::int as n
    from expenses
    group by currency_code order by currency_code
  `);

  const plannedTenantPayments = summary.filter((s) => s.categoryCode === "tenant_payment");
  const plannedDeposits = summary.filter((s) => s.categoryCode === "deposit_received");
  const plannedExpenses = summary.filter((s) => s.categoryCode === "operating_expense_charge");

  function matchTotals(label, opsRows, plannedRows) {
    const opsMap = new Map(opsRows.map((r) => [r.currency_code, Number(r.amount)]));
    const planMap = new Map(plannedRows.map((r) => [r.currencyCode, r.amount]));
    const currencies = new Set([...opsMap.keys(), ...planMap.keys()]);
    const diffs = [];
    for (const ccy of currencies) {
      const ops = opsMap.get(ccy) ?? 0;
      const plan = planMap.get(ccy) ?? 0;
      const diff = Math.round((plan - ops + Number.EPSILON) * 100) / 100;
      if (Math.abs(diff) > 0.01) {
        diffs.push({ currency: ccy, ops, plan, diff });
      }
    }
    if (diffs.length) {
      console.error(`STOP: ${label} mismatch`, diffs);
      process.exit(2);
    }
    console.log(`OK ${label} matches ops totals`);
  }

  matchTotals("tenant_payment vs paid non-deposit", opsPaidNonDeposit.rows, plannedTenantPayments);
  matchTotals("deposit_received vs paid deposits", opsPaidDeposit.rows, plannedDeposits);
  matchTotals("operating_expense vs expenses", opsExpenses.rows, plannedExpenses);

  // Charge count should equal non-cancelled non-deposit payments
  const chargeCount = summary
    .filter((s) => s.entryType === "charge" && s.categoryCode !== "operating_expense_charge")
    .reduce((n, s) => n + s.count, 0);
  const expectedCharges = payments.rows.filter(
    (r) => r.status !== "cancelled" && r.payment_kind !== "deposit"
  ).length;
  if (chargeCount !== expectedCharges) {
    console.error("STOP: charge count mismatch", { chargeCount, expectedCharges });
    process.exit(2);
  }
  console.log("OK charge count matches non-cancelled non-deposit payments");

  if (!apply) {
    console.log("Dry-run complete. Re-run with --apply to insert.");
    process.exit(0);
  }

  console.log(`Applying ${planned.length} ledger posts in batches…`);
  let inserted = 0;
  let skippedExisting = 0;
  const BATCH = 50;
  for (let i = 0; i < planned.length; i += BATCH) {
    const slice = planned.slice(i, i + BATCH);
    await client.query("begin");
    try {
      for (const post of slice) {
        const result = await insertPostIdempotent(client, post);
        if (result.inserted) inserted += 1;
        else skippedExisting += 1;
      }
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
    console.log(`Progress ${Math.min(i + BATCH, planned.length)}/${planned.length} (inserted=${inserted}, existing=${skippedExisting})`);
  }

  const after = await client.query(`select count(*)::int as ledger_rows from finance_ledger_entries`);
  const byCat = await client.query(`
    select category_code, currency_code, count(*)::int as n, coalesce(sum(amount),0)::float8 as amount
    from finance_ledger_entries
    where status = 'posted'
    group by 1,2
    order by 1,2
  `);

  console.log(
    JSON.stringify(
      {
        inserted,
        skippedExisting,
        ledgerRows: after.rows[0].ledger_rows,
        postedByCategory: byCat.rows
      },
      null,
      2
    )
  );
} finally {
  await client.end();
}
