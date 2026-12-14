#!/usr/bin/env node
/**
 * Phase 3 historical backfill dry-run (read-only).
 * Does NOT modify financial amounts. Reports:
 *  - 0079 allocation_status backfill preview (metadata only; applied by migration)
 *  - Optional invoice↔legacy charge link candidates (metadata; no ledger rewrite)
 *
 * Usage: node apps/web-manager/scripts/phase3-backfill-dry-run.mjs
 * Requires DATABASE_URL from repo root .env
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, "../../../.env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^\s*([\w.\-_]+)\s*=\s*(.*)?\s*$/);
    if (!m) continue;
    let v = m[2] || "";
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();

try {
  console.log("=== Phase 3 backfill dry-run (read-only) ===\n");

  const payments = await client.query(`
    select count(*)::int as total,
      count(*) filter (
        where exists (
          select 1 from invoice_payment_applications ipa
          where ipa.payment_id = p.id and ipa.organization_id = p.organization_id
            and ipa.applied_amount >= p.amount
        )
      )::int as would_fully_applied,
      count(*) filter (
        where exists (
          select 1 from invoice_payment_applications ipa
          where ipa.payment_id = p.id and ipa.organization_id = p.organization_id
        )
        and not exists (
          select 1 from invoice_payment_applications ipa
          where ipa.payment_id = p.id and ipa.organization_id = p.organization_id
            and ipa.applied_amount >= p.amount
        )
      )::int as would_partially_applied,
      count(*) filter (
        where not exists (
          select 1 from invoice_payment_applications ipa
          where ipa.payment_id = p.id and ipa.organization_id = p.organization_id
        )
      )::int as would_unapplied
    from payments p
  `);
  console.log("0079 allocation_status preview (metadata; migration UPDATE, no money change):");
  console.log(payments.rows[0]);

  const links = await client.query(`
    with inv as (
      select i.id as invoice_id, i.organization_id, i.lease_id, i.period,
             i.currency_code, i.total_amount::numeric as invoice_total, i.status
      from invoices i
      where i.period is not null and i.status <> 'void'
    ),
    chg as (
      select fle.organization_id, fle.lease_id,
             coalesce(p.charge_period, to_char(p.due_date, 'YYYY-MM')) as period,
             fle.ledger_event_id, fle.amount::numeric as charge_amount,
             fle.currency_code as charge_currency, fle.category_code
      from finance_ledger_entries fle
      join payments p on p.id = fle.payment_id and p.organization_id = fle.organization_id
      where fle.status = 'posted' and fle.entry_type = 'charge' and fle.source_type = 'payment'
    )
    select
      count(*)::int as period_invoices_nonvoid,
      count(*) filter (where chg.ledger_event_id is null)::int as no_legacy_charge,
      count(*) filter (
        where chg.ledger_event_id is not null
          and chg.charge_amount = inv.invoice_total
          and chg.charge_currency = inv.currency_code
      )::int as exact_match,
      count(*) filter (
        where chg.ledger_event_id is not null
          and not (chg.charge_amount = inv.invoice_total and chg.charge_currency = inv.currency_code)
      )::int as amount_or_ccy_mismatch
    from inv
    left join lateral (
      select * from chg
      where chg.organization_id = inv.organization_id
        and chg.lease_id = inv.lease_id
        and chg.period = inv.period
      order by case when category_code = 'rent_charge' then 0 else 1 end, ledger_event_id
      limit 1
    ) chg on true
  `);
  console.log("\nOptional legacy invoice→charge link candidates (metadata only; 0 money rewrite):");
  console.log(links.rows[0]);

  const moneyBackfill = {
    plannedLedgerRewrites: 0,
    plannedAmountUpdates: 0,
    requiresSeparateApproval: false,
    note:
      "No historical financial-amount backfill required for Phase 3 go-live. 0079 sets allocation_status only. Legacy link metadata can be set on next issue or optional non-money UPDATE after migrate."
  };
  console.log("\nMoney-modifying backfill plan:");
  console.log(moneyBackfill);

  if (links.rows[0].amount_or_ccy_mismatch > 0) {
    console.error("\nSTOP: amount/ccy mismatches on period invoices — do not silent-link.");
    process.exit(2);
  }

  console.log("\nDRY-RUN PASS — safe to apply schema migrations 0073–0079.");
} finally {
  await client.end();
}
