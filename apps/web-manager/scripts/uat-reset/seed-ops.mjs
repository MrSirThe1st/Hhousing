import {
  ACCOUNTS,
  BYPASS_EMAILS,
  OPERATING_ORG_ID,
  OPERATING_SUBSCRIPTION_ID,
  ORGS,
  PLATFORM_OPERATING_ORG_ID,
  PLATFORM_PRINCIPAL_EMAIL,
  PROPERTIES,
  RESELLER_PRINCIPAL_EMAIL,
  SEED_PASSWORD
} from "./dataset.mjs";

async function findUserId(client, email) {
  const result = await client.query(
    `select id::text as id from auth.users where lower(email) = lower($1) limit 1`,
    [email]
  );
  return result.rows[0]?.id ?? null;
}

async function ensureAuthUser(client, supabase, account) {
  const existing = await findUserId(client, account.email);
  if (existing) return existing;
  if (!account.createIfMissing) {
    throw new Error(`Required account ${account.email} is missing.`);
  }
  const { data, error } = await supabase.auth.admin.createUser({
    email: account.email,
    password: SEED_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: account.fullName, uat_seed: true }
  });
  if (error) throw new Error(`Failed creating ${account.email}: ${error.message}`);
  return data.user.id;
}

export async function seedOperationalShell(client, supabase) {
  await client.query("begin");
  try {
    const result = await seedOperationalShellInTransaction(client, supabase);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

async function seedOperationalShellInTransaction(client, supabase) {
  const users = {};
  for (const account of ACCOUNTS) {
    users[account.email] = await ensureAuthUser(client, supabase, account);
  }
  users["marcilungambuyu+orbit-sibling@gmail.com"] = await findUserId(
    client,
    "marcilungambuyu+orbit-sibling@gmail.com"
  );

  for (const org of [ORGS.gestion, ORGS.acacias, ORGS.palmier]) {
    await client.query(
      `insert into organizations (
         id, name, status, platform_experience, brand_id, reseller_id, org_kind,
         reporting_currency, city, country, principal_user_id
       ) values ($1,$2,'active',$3,$4,$5,$6,'USD',$7,'CD',$8)`,
      [
        org.id,
        org.name,
        org.experience,
        org.brandId,
        org.resellerId,
        org.orgKind,
        org.city,
        org.id === ORGS.gestion.id
          ? users["landlord1@seed.demo"]
          : org.id === ORGS.acacias.id
            ? users["landlord2@seed.demo"]
            : users["uat.palmier.pm@seed.demo"]
      ]
    );
  }

  await client.query(
    `insert into organization_subscriptions (id, organization_id, package_id, status, starts_at)
     values ($1,$2,$3,'active', now())
     on conflict (organization_id) do nothing`,
    [ORGS.palmier.subscriptionId, ORGS.palmier.id, ORGS.palmier.packageId]
  );

  const memberships = [
    ["uat_mem_gestion_landlord", ORGS.gestion.id, users["landlord1@seed.demo"], "operator", true],
    ["uat_mem_gestion_pm", ORGS.gestion.id, users["pm1@seed.demo"], "operator", false],
    ["uat_mem_gestion_maintenance", ORGS.gestion.id, users["pm2@seed.demo"], "operator", false],
    ["uat_mem_gestion_accountant", ORGS.gestion.id, users["uat.accountant@seed.demo"], "operator", false],
    ["uat_mem_gestion_leasing", ORGS.gestion.id, users["uat.leasing@seed.demo"], "operator", false],
    ["uat_mem_gestion_isolation", ORGS.gestion.id, users["marcilungambuyu+haraka-isolation@gmail.com"], "operator", false],
    ["uat_mem_acacias_landlord", ORGS.acacias.id, users["landlord2@seed.demo"], "operator", true],
    ["uat_mem_palmier_pm", ORGS.palmier.id, users["uat.palmier.pm@seed.demo"], "operator", true]
  ];
  for (const [id, orgId, userId, role, canOwn] of memberships) {
    if (!userId) throw new Error(`Missing user for membership ${id}`);
    await client.query(
      `insert into organization_memberships (
         id, organization_id, user_id, role, status, can_own_properties
       ) values ($1,$2,$3,$4,'active',$5)`,
      [id, orgId, userId, role, canOwn]
    );
  }

  for (const orgId of [ORGS.gestion.id, ORGS.acacias.id, ORGS.palmier.id, OPERATING_ORG_ID]) {
    await client.query(
      `insert into team_functions (
         id, organization_id, function_code, display_name, description, permissions
       )
       select concat($1::text, '_func_', lower(defaults.function_code)), $1::text,
              defaults.function_code, defaults.display_name, defaults.description, defaults.permissions::jsonb
       from (values
         ('LEASING_AGENT', 'Property Manager', 'Operations locatives', '["view_properties", "manage_properties", "create_lease", "edit_lease", "view_lease", "manage_tenants", "view_tenants", "message_tenants", "view_documents", "upload_documents"]'),
         ('ACCOUNTANT', 'Accountant', 'Finances', '["view_lease", "view_payments", "record_payment", "export_payment_reports", "view_documents", "view_income_reports", "view_org_billing", "manage_org_billing"]'),
         ('MAINTENANCE_MANAGER', 'Maintenance Technician', 'Maintenance', '["manage_maintenance", "assign_vendors", "view_maintenance", "update_maintenance_status", "view_documents"]'),
         ('ADMIN', 'Admin', 'Acces complet', '["*"]')
       ) as defaults(function_code, display_name, description, permissions)
       where not exists (
         select 1 from team_functions existing
         where existing.organization_id = $1::text and existing.function_code = defaults.function_code
       )`,
      [orgId]
    );
  }

  const assignments = [
    [ORGS.gestion.id, "uat_mem_gestion_landlord", "ADMIN"],
    [ORGS.gestion.id, "uat_mem_gestion_pm", "ADMIN"],
    [ORGS.gestion.id, "uat_mem_gestion_maintenance", "MAINTENANCE_MANAGER"],
    [ORGS.gestion.id, "uat_mem_gestion_accountant", "ACCOUNTANT"],
    [ORGS.gestion.id, "uat_mem_gestion_leasing", "LEASING_AGENT"],
    [ORGS.gestion.id, "uat_mem_gestion_isolation", "ADMIN"],
    [ORGS.acacias.id, "uat_mem_acacias_landlord", "ADMIN"],
    [ORGS.palmier.id, "uat_mem_palmier_pm", "ADMIN"]
  ];
  const operatingMembers = await client.query(
    `select id from organization_memberships where organization_id = $1`,
    [OPERATING_ORG_ID]
  );
  for (const row of operatingMembers.rows) {
    assignments.push([OPERATING_ORG_ID, row.id, "ADMIN"]);
  }
  for (const [orgId, memberId, code] of assignments) {
    const functionRow = await client.query(
      `select id from team_functions
       where organization_id = $1 and function_code = $2
       limit 1`,
      [orgId, code]
    );
    const functionId = functionRow.rows[0]?.id;
    if (!functionId) throw new Error(`Missing team function ${code} for ${orgId}`);
    await client.query(
      `insert into member_functions (id, organization_id, member_id, function_id, assigned_by)
       values ($1,$2,$3,$4,$5)
       on conflict do nothing`,
      [
        `uat_mf_${memberId}_${code.toLowerCase()}`,
        orgId,
        memberId,
        functionId,
        users["landlord1@seed.demo"]
      ]
    );
  }

  const owners = [
    ["uat_own_horizon_org", ORGS.gestion.id, ORGS.gestion.name, "organization"],
    ["uat_own_horizon", ORGS.gestion.id, "Béatrice Horizon", "client"],
    ["uat_own_acacias_org", ORGS.acacias.id, ORGS.acacias.name, "organization"],
    ["uat_own_acacias", ORGS.acacias.id, "Didier Acacias", "client"],
    ["uat_own_palmier_org", ORGS.palmier.id, ORGS.palmier.name, "organization"],
    ["uat_own_palmier", ORGS.palmier.id, "Eric Palmier", "client"],
    ["uat_own_nhood_org", OPERATING_ORG_ID, ORGS.operating.name, "organization"],
    ["uat_own_nhood", OPERATING_ORG_ID, "Amina Nhood", "client"]
  ];
  for (const [id, orgId, name, ownerType] of owners) {
    await client.query(
      `insert into owners (
         id, organization_id, name, full_name, owner_type, is_company, company_name, country, city
       ) values ($1,$2,$3,$3,$4,$5,$6,'CD','Kinshasa')`,
      [id, orgId, name, ownerType, ownerType === "organization", ownerType === "organization" ? name : null]
    );
  }

  const portal = [
    ["uat_opa_horizon", "uat_own_horizon", ORGS.gestion.id, users["owner1@seed.demo"], "owner1@seed.demo"],
    ["uat_opa_acacias", "uat_own_acacias", ORGS.acacias.id, users["owner2@seed.demo"], "owner2@seed.demo"],
    ["uat_opa_palmier", "uat_own_palmier", ORGS.palmier.id, users["uat.owner.palmier@seed.demo"], "uat.owner.palmier@seed.demo"],
    ["uat_opa_nhood", "uat_own_nhood", OPERATING_ORG_ID, users["uat.owner.nhood@seed.demo"], "uat.owner.nhood@seed.demo"]
  ];
  for (const [id, ownerId, orgId, userId, email] of portal) {
    await client.query(
      `update owners set user_id = $2 where id = $1`,
      [ownerId, userId]
    );
    await client.query(
      `insert into owner_portal_accesses (
         id, owner_id, organization_id, user_id, email, status, invited_by_user_id
       ) values ($1,$2,$3,$4,$5,'active',$6)`,
      [id, ownerId, orgId, userId, email, users["landlord1@seed.demo"]]
    );
  }

  for (const property of PROPERTIES) {
    const org = ORGS[property.orgKey];
    await client.query(
      `insert into properties (
         id, organization_id, name, address, city, country_code, status,
         management_context, owner_name, owner_id, property_type, use_class
       ) values ($1,$2,$3,$4,$5,'CD','active','managed',$6,$7,$8,$9)`,
      [
        property.id,
        org.id,
        property.name,
        property.address,
        property.city,
        property.ownerName,
        property.ownerId,
        property.propertyType,
        property.useClass
      ]
    );
    for (const unit of property.units) {
      await client.query(
        `insert into units (
           id, organization_id, property_id, unit_number, monthly_rent_amount,
           currency_code, status, deposit_amount, use_class
         ) values ($1,$2,$3,$4,$5,$6,'vacant',$7,$8)`,
        [unit.id, org.id, property.id, unit.number, unit.rent, unit.currency, unit.deposit, unit.useClass]
      );
    }
  }

  await client.query(
    `insert into listings (
       id, organization_id, property_id, unit_id, status, marketing_description,
       is_featured, published_at, created_by_user_id, updated_by_user_id
     ) values (
       'uat_lst_horizon_a4', $1, 'uat_prp_horizon', 'uat_unt_horizon_a4', 'published',
       'Appartement lumineux à louer à la Résidence Horizon, Gombe.',
       true, now(), $2, $2
     )`,
    [ORGS.gestion.id, users["landlord1@seed.demo"]]
  );

  const platformPrincipalId =
    users[PLATFORM_PRINCIPAL_EMAIL] ?? (await findUserId(client, PLATFORM_PRINCIPAL_EMAIL));
  const resellerPrincipalId =
    users[RESELLER_PRINCIPAL_EMAIL] ?? (await findUserId(client, RESELLER_PRINCIPAL_EMAIL));
  if (!platformPrincipalId) {
    throw new Error(`Missing designated platform principal ${PLATFORM_PRINCIPAL_EMAIL}`);
  }
  if (!resellerPrincipalId) {
    throw new Error(`Missing designated reseller principal ${RESELLER_PRINCIPAL_EMAIL}`);
  }

  await client.query(`update platform_admins set is_principal = false where is_principal = true`);
  await client.query(
    `update platform_admins set is_principal = true where user_id = $1::uuid and status = 'active'`,
    [platformPrincipalId]
  );
  await client.query(
    `insert into organizations (
       id, name, status, platform_experience, brand_id, reseller_id, org_kind,
       reporting_currency, principal_user_id
     ) values ($1, 'Haraka Property', 'active', 'entreprise', 'brand_haraka', null, 'platform_operating', 'USD', $2)
     on conflict (id) do update set
       org_kind = 'platform_operating',
       principal_user_id = excluded.principal_user_id,
       status = 'active'`,
    [PLATFORM_OPERATING_ORG_ID, platformPrincipalId]
  );
  await client.query(
    `insert into organization_memberships (
       id, organization_id, user_id, role, status, can_own_properties
     ) values ($1, $2, $3::uuid, 'operator', 'active', true)
     on conflict (organization_id, user_id) do update set status = 'active', role = 'operator'`,
    [`uat_mem_haraka_operating_principal`, PLATFORM_OPERATING_ORG_ID, platformPrincipalId]
  );
  await client.query(
    `insert into team_functions (
       id, organization_id, function_code, display_name, description, permissions
     )
     select concat($1::text, '_func_', lower(defaults.function_code)), $1::text,
            defaults.function_code, defaults.display_name, defaults.description, defaults.permissions::jsonb
     from (values
       ('LEASING_AGENT', 'Property Manager', 'Operations locatives', '["view_properties", "manage_properties", "create_lease", "edit_lease", "view_lease", "manage_tenants", "view_tenants", "message_tenants", "view_documents", "upload_documents"]'),
       ('ACCOUNTANT', 'Accountant', 'Finances', '["view_lease", "view_payments", "record_payment", "export_payment_reports", "view_documents", "view_income_reports", "view_org_billing", "manage_org_billing"]'),
       ('MAINTENANCE_MANAGER', 'Maintenance Technician', 'Maintenance', '["manage_maintenance", "assign_vendors", "view_maintenance", "update_maintenance_status", "view_documents"]'),
       ('ADMIN', 'Admin', 'Acces complet', '["*"]')
     ) as defaults(function_code, display_name, description, permissions)
     where not exists (
       select 1 from team_functions existing
       where existing.organization_id = $1::text and existing.function_code = defaults.function_code
     )`,
    [PLATFORM_OPERATING_ORG_ID]
  );
  const harakaPrincipalMembership = await client.query(
    `select id from organization_memberships
     where organization_id = $1 and user_id = $2
     limit 1`,
    [PLATFORM_OPERATING_ORG_ID, platformPrincipalId]
  );
  if (!harakaPrincipalMembership.rows[0]) {
    throw new Error("Haraka operating principal membership missing");
  }
  await client.query(
    `insert into member_functions (id, organization_id, member_id, function_id, assigned_by)
     select $1, $2, $3, team_functions.id, $4
     from team_functions
     where team_functions.organization_id = $2
       and team_functions.function_code = 'ADMIN'
     on conflict do nothing`,
    [
      "uat_mf_haraka_operating_principal_admin",
      PLATFORM_OPERATING_ORG_ID,
      harakaPrincipalMembership.rows[0].id,
      platformPrincipalId
    ]
  );

  await client.query(
    `update reseller_admins set is_principal = false
     where reseller_id = 'reseller_nhood_synthetic' and is_principal = true`
  );
  await client.query(
    `update reseller_admins set is_principal = true
     where user_id = $1::uuid and reseller_id = 'reseller_nhood_synthetic' and status = 'active'`,
    [resellerPrincipalId]
  );
  await client.query(
    `update organizations
     set principal_user_id = $2, org_kind = 'reseller_operating', status = 'active'
     where id = $1`,
    [OPERATING_ORG_ID, resellerPrincipalId]
  );
  await client.query(
    `insert into organization_memberships (
       id, organization_id, user_id, role, status, can_own_properties
     ) values ($1, $2, $3::uuid, 'operator', 'active', true)
     on conflict (organization_id, user_id) do update set status = 'active', role = 'operator'`,
    [`uat_mem_nhood_operating_principal`, OPERATING_ORG_ID, resellerPrincipalId]
  );
  await client.query(
    `delete from organization_memberships
     where organization_id = $1
       and user_id <> $2::text`,
    [OPERATING_ORG_ID, resellerPrincipalId]
  );

  const officialPackageId = "pkg_official_core_reseller_nhood_synthetic";
  await client.query(
    `insert into commercial_packages (
       id, reseller_id, code, name, description, status, is_default
     ) values ($1, 'reseller_nhood_synthetic', 'official_core', 'Core interne',
       'Complimentary full Core for the official operating organization', 'active', false)
     on conflict (reseller_id, code) do nothing`,
    [officialPackageId]
  );
  await client.query(
    `insert into package_entitlements (package_id, module_key, enabled)
     select package.id, module.module_key, true
     from commercial_packages package
     cross join (
       values
         ('portfolio'), ('occupants'), ('leases'), ('billing'),
         ('maintenance'), ('documents'), ('tasks_comms'), ('analytics_owner')
     ) as module(module_key)
     where package.reseller_id = 'reseller_nhood_synthetic'
       and package.code = 'official_core'
     on conflict (package_id, module_key) do update set enabled = true`
  );
  await client.query(
    `insert into organization_subscriptions (id, organization_id, package_id, status, starts_at)
     select $1, $2, package.id, 'active', now()
     from commercial_packages package
     where package.reseller_id = 'reseller_nhood_synthetic'
       and package.code = 'official_core'
     on conflict (organization_id) do update set
       package_id = excluded.package_id,
       status = 'active'`,
    [OPERATING_SUBSCRIPTION_ID, OPERATING_ORG_ID]
  );

  const bypassUserIds = [];
  for (const email of BYPASS_EMAILS) {
    const userId = users[email] ?? (await findUserId(client, email));
    if (!userId) continue;
    bypassUserIds.push(userId);
    await client.query(
      `insert into maintenance_bypass_users (user_id, note)
       values ($1, 'UAT acceptance reset')
       on conflict (user_id) do nothing`,
      [userId]
    );
  }
  if (bypassUserIds.length > 0) {
    await client.query(
      `delete from maintenance_bypass_users
       where user_id <> all($1::uuid[])`,
      [bypassUserIds]
    );
  }

  return { users };
}
