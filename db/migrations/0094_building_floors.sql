-- Nullable by design. Neither names nor occupancy establish an existing floor.
-- Roll back application first, export assignments, then remove triggers,
-- functions and columns in that order. Dropping columns loses floor data.
alter table properties add column upper_floor_count integer
  check (upper_floor_count is null or upper_floor_count between 0 and 999 and property_type = 'multi_unit');
alter table units add column floor_number integer check (floor_number between 0 and 999);

-- Serialize assignment with changes to the parent building.
create function check_unit_floor() returns trigger language plpgsql as $$
declare highest integer;
begin
  if new.floor_number is not null then
    select upper_floor_count into highest from properties
      where id = new.property_id and organization_id = new.organization_id for update;
    if highest is null or new.floor_number > highest then
      raise exception 'INVALID_UNIT_FLOOR' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger validate_unit_floor before insert or update of floor_number, property_id, organization_id
  on units for each row execute function check_unit_floor();

create function check_building_floors() returns trigger language plpgsql as $$
begin
  if exists (select 1 from units where organization_id = new.organization_id
      and property_id = new.id and floor_number > coalesce(new.upper_floor_count, -1)) then
    raise exception 'ASSIGNED_UNIT_FLOOR' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger validate_building_floors before update of upper_floor_count on properties
  for each row when (old.upper_floor_count is distinct from new.upper_floor_count)
  execute function check_building_floors();
