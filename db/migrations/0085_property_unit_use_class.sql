-- Phase 5 NHO-37. Minimal mixed-use attributes. Not commercial CAM/NNN.
-- Prepared only. Do not apply until Marc approves the migration run.
-- Rollback: alter table units drop column if exists use_class;
--           alter table properties drop column if exists use_class;

alter table properties
  add column if not exists use_class text not null default 'residential';

alter table properties
  drop constraint if exists properties_use_class_check;

alter table properties
  add constraint properties_use_class_check
  check (use_class in ('residential', 'mixed_use'));

alter table units
  add column if not exists use_class text not null default 'residential';

alter table units
  drop constraint if exists units_use_class_check;

alter table units
  add constraint units_use_class_check
  check (use_class in ('residential', 'retail'));
