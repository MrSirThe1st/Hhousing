-- Phase 5 NHO-39. Org-scoped CSV import idempotency.
-- Prepared only. Do not apply until Marc approves the migration run.
-- Rollback: drop table if exists data_import_keys; drop table if exists data_import_batches;

create table if not exists data_import_batches (
  id text primary key,
  organization_id text not null references organizations(id) on delete cascade,
  idempotency_key text not null,
  status text not null check (status in ('committed')),
  report jsonb not null,
  created_by_user_id text,
  created_at timestamptz not null default now(),
  unique (organization_id, idempotency_key)
);

create index if not exists idx_data_import_batches_org
  on data_import_batches (organization_id, created_at desc);

create table if not exists data_import_keys (
  organization_id text not null references organizations(id) on delete cascade,
  entity_kind text not null check (
    entity_kind in ('property', 'unit', 'tenant', 'lease', 'opening_balance')
  ),
  external_key text not null,
  internal_id text not null,
  batch_id text not null references data_import_batches(id) on delete cascade,
  primary key (organization_id, entity_kind, external_key)
);
