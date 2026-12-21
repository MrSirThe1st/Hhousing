import { OPERATING_ORG_ID, OPERATING_SUBSCRIPTION_ID } from "./dataset.mjs";

const PRESERVE_TABLES = [
  "brands",
  "brand_hosts",
  "resellers",
  "reseller_admins",
  "commercial_packages",
  "package_entitlements",
  "finance_ledger_accounts",
  "finance_ledger_categories",
  "service_provider_categories",
  "platform_billing_settings",
  "platform_runtime_settings",
  "platform_admins",
  "platform_audit_logs"
];

const DELETE_STATEMENTS = [
  "delete from invoice_payment_applications",
  "delete from invoice_line_items",
  "delete from invoice_email_jobs",
  "delete from pawapay_transaction_allocations",
  "delete from pawapay_transactions",
  "delete from invoices",
  "delete from move_out_charges",
  "delete from move_out_inspections",
  "delete from move_outs",
  "delete from tasks",
  "delete from calendar_events",
  "delete from messages",
  "delete from conversations",
  "delete from listing_applications",
  "delete from saved_listings",
  "delete from listings",
  "delete from maintenance_request_events",
  "delete from maintenance_requests",
  "delete from documents",
  "delete from data_import_keys",
  "delete from data_import_batches",
  "delete from whatsapp_messages",
  "delete from tenant_login_otps",
  "delete from tenant_invitations",
  "delete from team_member_invitations",
  "delete from owner_invitations",
  "delete from viewing_requests",
  "delete from expenses",
  "delete from finance_ledger_entries",
  "delete from payments",
  "delete from lease_credit_balances",
  "delete from lease_charge_templates",
  "delete from lease_economic_terms",
  "delete from leases",
  "delete from tenants",
  "delete from property_service_providers",
  "delete from service_providers",
  "delete from units",
  "delete from properties",
  "delete from owner_portal_accesses",
  "delete from owners",
  "delete from exchange_rates",
  "delete from audit_logs",
  "delete from email_templates",
  `delete from platform_subscription_invoices where organization_id <> '${OPERATING_ORG_ID}'`,
  `delete from organization_subscriptions where id <> '${OPERATING_SUBSCRIPTION_ID}'`,
  "delete from member_functions",
  `delete from organization_memberships
     where organization_id not in ('${OPERATING_ORG_ID}', 'org_haraka_operating')
        or (
          organization_id = '${OPERATING_ORG_ID}'
          and user_id::text not in (
            select user_id::text from reseller_admins
            where reseller_id = 'reseller_nhood_synthetic'
              and status = 'active'
              and is_principal = true
          )
        )
        or (
          organization_id = 'org_haraka_operating'
          and user_id::text not in (
            select user_id::text from platform_admins
            where status = 'active' and is_principal = true
          )
        )`,
  `delete from team_functions where organization_id not in ('${OPERATING_ORG_ID}', 'org_haraka_operating')`,
  "delete from reseller_customer_invitations",
  "delete from provisioning_requests",
  `delete from organizations where id not in ('${OPERATING_ORG_ID}', 'org_haraka_operating')`
];

export async function readPreserveSnapshot(client) {
  const snapshot = {};
  for (const table of PRESERVE_TABLES) {
    const result = await client.query(`select count(*)::int as n from ${table}`);
    snapshot[table] = result.rows[0].n;
  }
  const maintenance = await client.query(
    `select global_maintenance_enabled from platform_runtime_settings where id = 'default'`
  );
  snapshot.global_maintenance_enabled = maintenance.rows[0]?.global_maintenance_enabled === true;
  const operating = await client.query(
    `select count(*)::int as n from organizations where id = $1`,
    [OPERATING_ORG_ID]
  );
  snapshot.operating_org = operating.rows[0].n;
  const operatingSub = await client.query(
    `select count(*)::int as n from organization_subscriptions where id = $1`,
    [OPERATING_SUBSCRIPTION_ID]
  );
  snapshot.operating_subscription = operatingSub.rows[0].n;
  return snapshot;
}

export async function readOperationalCounts(client) {
  const tables = [
    "organizations",
    "properties",
    "units",
    "leases",
    "tenants",
    "payments",
    "invoices",
    "finance_ledger_entries",
    "expenses",
    "documents",
    "owners"
  ];
  const counts = {};
  for (const table of tables) {
    const result = await client.query(`select count(*)::int as n from ${table}`);
    counts[table] = result.rows[0].n;
  }
  const storage = await client.query(
    `select bucket_id, count(*)::int as n from storage.objects group by 1 order by 1`
  );
  counts.storage = Object.fromEntries(storage.rows.map((row) => [row.bucket_id, row.n]));
  return counts;
}

export async function cleanupOperationalData(client) {
  await client.query("begin");
  try {
    try {
      await client.query(
        `alter table organization_memberships disable trigger organization_memberships_principal_protect`
      );
    } catch (error) {
      if (error?.code !== "42704") throw error;
    }
    for (const sql of DELETE_STATEMENTS) {
      try {
        await client.query(sql);
      } catch (error) {
        if (error?.code === "42P01") continue;
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Cleanup failed on: ${sql}\n${message}`);
      }
    }
    try {
      await client.query(
        `alter table organization_memberships enable trigger organization_memberships_principal_protect`
      );
    } catch (error) {
      if (error?.code !== "42704") throw error;
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

export function isOperationalStorageObject(bucketId, name) {
  if (bucketId === "documents" && name.startsWith("users/")) return false;
  if (bucketId === "listing-media" || bucketId === "maintenance-photos") return true;
  if (bucketId === "public-media") return true;
  if (bucketId === "documents") return true;
  return false;
}

export async function cleanupStorage(client, supabase) {
  const objects = await client.query(`select bucket_id, name from storage.objects order by 1, 2`);
  const grouped = new Map();
  for (const row of objects.rows) {
    if (!isOperationalStorageObject(row.bucket_id, row.name)) continue;
    const list = grouped.get(row.bucket_id) ?? [];
    list.push(row.name);
    grouped.set(row.bucket_id, list);
  }
  let deleted = 0;
  for (const [bucket, names] of grouped) {
    for (let i = 0; i < names.length; i += 50) {
      const chunk = names.slice(i, i + 50);
      const { error } = await supabase.storage.from(bucket).remove(chunk);
      if (error) throw new Error(`Storage cleanup failed for ${bucket}: ${error.message}`);
      deleted += chunk.length;
    }
  }
  return deleted;
}

export function assertPreserveUnchanged(before, after) {
  for (const key of Object.keys(before)) {
    if (before[key] !== after[key]) {
      throw new Error(`Preserve-set changed for ${key}: ${before[key]} -> ${after[key]}`);
    }
  }
  if (after.global_maintenance_enabled !== true) {
    throw new Error("Global maintenance is no longer enabled.");
  }
}
