import { EXPECTED, ORGS } from "./dataset.mjs";

async function money(client, sql, params) {
  const result = await client.query(sql, params);
  return Number(result.rows[0]?.amount ?? 0);
}

export async function reconcileUatBooks(client) {
  const report = {};
  const failures = [];

  for (const [orgKey, expectedByCurrency] of Object.entries(EXPECTED)) {
    const organizationId = ORGS[orgKey].id;
    report[orgKey] = {};
    for (const [currency, expected] of Object.entries(expectedByCurrency)) {
      const collected = await money(
        client,
        `select coalesce(sum(amount),0)::numeric as amount
         from finance_ledger_entries
         where organization_id = $1 and currency_code = $2
           and status = 'posted' and category_code = 'tenant_payment'`,
        [organizationId, currency]
      );
      const depositsIn = await money(
        client,
        `select coalesce(sum(amount),0)::numeric as amount
         from finance_ledger_entries
         where organization_id = $1 and currency_code = $2
           and status = 'posted' and category_code = 'deposit_received'`,
        [organizationId, currency]
      );
      const depositsOut = await money(
        client,
        `select coalesce(sum(amount),0)::numeric as amount
         from finance_ledger_entries
         where organization_id = $1 and currency_code = $2
           and status = 'posted' and category_code = 'deposit_refund'`,
        [organizationId, currency]
      );
      const expenses = await money(
        client,
        `select coalesce(sum(amount),0)::numeric as amount
         from finance_ledger_entries
         where organization_id = $1 and currency_code = $2
           and status = 'posted' and category_code = 'operating_expense_charge'`,
        [organizationId, currency]
      );
      const receivable = await money(
        client,
        `select coalesce(sum(total_amount - amount_paid),0)::numeric as amount
         from invoices
         where organization_id = $1 and currency_code = $2
           and status in ('issued', 'partial')`,
        [organizationId, currency]
      );
      const ledgerReceivable = await money(
        client,
        `select (
            coalesce(sum(amount) filter (
              where category_code in ('rent_charge', 'prorated_rent_charge', 'fee_charge', 'penalty_charge')
            ), 0)
            - coalesce(sum(amount) filter (where category_code = 'tenant_payment'), 0)
          )::numeric as amount
         from finance_ledger_entries
         where organization_id = $1 and currency_code = $2 and status = 'posted'`,
        [organizationId, currency]
      );
      if (Math.abs(ledgerReceivable - receivable) > 0.001) {
        failures.push(
          `${orgKey} ${currency} ledger AR ${ledgerReceivable} != invoice remaining ${receivable}`
        );
      }
      const actual = {
        collected,
        receivable,
        ledgerReceivable,
        deposits: depositsIn - depositsOut,
        expenses
      };
      report[orgKey][currency] = actual;
      for (const key of Object.keys(expected)) {
        if (Math.abs(actual[key] - expected[key]) > 0.001) {
          failures.push(
            `${orgKey} ${currency} ${key}: expected ${expected[key]}, got ${actual[key]}`
          );
        }
      }
    }
  }

  const portfolio = await client.query(
    `select
       (select count(*) from organizations)::int as organizations,
       (select count(*) from properties)::int as properties,
       (select count(*) from units)::int as units,
       (select global_maintenance_enabled from platform_runtime_settings where id = 'default') as maintenance`
  );

  return { report, failures, portfolio: portfolio.rows[0] };
}
