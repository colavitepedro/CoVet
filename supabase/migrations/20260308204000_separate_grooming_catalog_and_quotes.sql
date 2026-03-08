begin;

create index if not exists catalog_items_clinic_grooming_kind_idx
  on public.catalog_items (clinic_id, kind, grooming_service_kind, is_active)
  where kind = 'grooming';

with grooming_usage as (
  select
    a.clinic_id,
    a.grooming_bath_catalog_item_id as catalog_item_id,
    'bath'::public.grooming_catalog_kind as usage_kind
  from public.appointments a
  where a.grooming_bath_catalog_item_id is not null

  union all

  select
    a.clinic_id,
    a.grooming_trim_catalog_item_id as catalog_item_id,
    'trim'::public.grooming_catalog_kind as usage_kind
  from public.appointments a
  where a.grooming_trim_catalog_item_id is not null
),
resolved_usage as (
  select
    clinic_id,
    catalog_item_id,
    case
      when bool_or(usage_kind = 'bath') and bool_or(usage_kind = 'trim') then 'bath_trim'::public.grooming_catalog_kind
      when bool_or(usage_kind = 'bath') then 'bath'::public.grooming_catalog_kind
      else 'trim'::public.grooming_catalog_kind
    end as grooming_kind
  from grooming_usage
  group by clinic_id, catalog_item_id
)
update public.catalog_items ci
set
  kind = 'grooming',
  grooming_service_kind = resolved_usage.grooming_kind,
  track_stock = false,
  current_stock = 0,
  updated_at = now()
from resolved_usage
where ci.id = resolved_usage.catalog_item_id
  and ci.clinic_id = resolved_usage.clinic_id
  and (
    ci.kind is distinct from 'grooming'
    or ci.grooming_service_kind is distinct from resolved_usage.grooming_kind
    or ci.track_stock is distinct from false
    or ci.current_stock is distinct from 0
  );

update public.catalog_items ci
set
  kind = 'grooming',
  grooming_service_kind = case
    when lower(coalesce(ci.name, '') || ' ' || coalesce(ci.description, '')) like '%banho%'
         and lower(coalesce(ci.name, '') || ' ' || coalesce(ci.description, '')) like '%tosa%'
      then 'bath_trim'::public.grooming_catalog_kind
    when lower(coalesce(ci.name, '') || ' ' || coalesce(ci.description, '')) like '%tosa%'
      then 'trim'::public.grooming_catalog_kind
    else 'bath'::public.grooming_catalog_kind
  end,
  track_stock = false,
  current_stock = 0,
  updated_at = now()
where ci.kind = 'service'
  and ci.grooming_service_kind is null
  and (
    lower(coalesce(ci.name, '') || ' ' || coalesce(ci.description, '')) like '%banho%'
    or lower(coalesce(ci.name, '') || ' ' || coalesce(ci.description, '')) like '%tosa%'
    or lower(coalesce(ci.name, '') || ' ' || coalesce(ci.description, '')) like '%groom%'
  );

alter table public.catalog_items
  drop constraint if exists catalog_items_grooming_kind_chk;

alter table public.catalog_items
  add constraint catalog_items_grooming_kind_chk
  check (
    (
      kind = 'grooming'
      and grooming_service_kind is not null
      and track_stock = false
    )
    or (
      kind <> 'grooming'
      and grooming_service_kind is null
    )
  );

do $$
declare
  v_constraint_name text;
begin
  for v_constraint_name in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.quote_items'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%item_type%'
      and pg_get_constraintdef(c.oid) ilike '%catalog_item_id%'
      and pg_get_constraintdef(c.oid) ilike '%package_id%'
  loop
    execute format('alter table public.quote_items drop constraint %I', v_constraint_name);
  end loop;
end $$;

update public.quote_items qi
set item_type = 'grooming'
from public.catalog_items ci
where qi.clinic_id = ci.clinic_id
  and qi.catalog_item_id = ci.id
  and ci.kind = 'grooming'
  and qi.item_type = 'service';

alter table public.quote_items
  add constraint quote_items_type_fk_consistency_chk
  check (
    (
      item_type in ('product', 'service', 'grooming')
      and catalog_item_id is not null
      and package_id is null
      and vaccination_id is null
    )
    or (
      item_type = 'package'
      and package_id is not null
      and catalog_item_id is null
      and vaccination_id is null
    )
    or (
      item_type::text = 'vaccine'
      and vaccination_id is not null
      and catalog_item_id is null
      and package_id is null
    )
    or (
      item_type = 'reward'
      and catalog_item_id is null
      and package_id is null
      and vaccination_id is null
    )
  );

create or replace function public.validate_quote_item_context()
returns trigger
language plpgsql
as $$
declare
  v_catalog_kind public.catalog_item_kind;
  v_catalog_name text;
  v_package_name text;
  v_vaccine_name text;
  v_vaccine_dose text;
  v_quote_customer_id uuid;
  v_quote_pet_id uuid;
  v_vaccine_customer_id uuid;
  v_vaccine_pet_id uuid;
begin
  if new.item_type in ('product', 'service', 'grooming') then
    select kind, name
    into v_catalog_kind, v_catalog_name
    from public.catalog_items
    where id = new.catalog_item_id
      and clinic_id = new.clinic_id;

    if not found then
      raise exception 'Item de catalogo nao encontrado para o orcamento';
    end if;

    if (new.item_type = 'product' and v_catalog_kind <> 'product')
       or (new.item_type = 'service' and v_catalog_kind <> 'service')
       or (new.item_type = 'grooming' and v_catalog_kind <> 'grooming') then
      raise exception 'Tipo do item diverge do tipo do catalogo';
    end if;

    if length(btrim(coalesce(new.description, ''))) = 0 then
      new.description := v_catalog_name;
    end if;
  elsif new.item_type = 'package' then
    select name
    into v_package_name
    from public.packages
    where id = new.package_id
      and clinic_id = new.clinic_id;

    if not found then
      raise exception 'Pacote nao encontrado para o orcamento';
    end if;

    if length(btrim(coalesce(new.description, ''))) = 0 then
      new.description := v_package_name;
    end if;
  elsif new.item_type::text = 'vaccine' then
    select q.customer_id, q.pet_id
    into v_quote_customer_id, v_quote_pet_id
    from public.quotes q
    where q.id = new.quote_id
      and q.clinic_id = new.clinic_id;

    if not found then
      raise exception 'Orcamento nao encontrado';
    end if;

    select v.vaccine_name, v.dose, v.customer_id, v.pet_id
    into v_vaccine_name, v_vaccine_dose, v_vaccine_customer_id, v_vaccine_pet_id
    from public.vaccinations v
    where v.id = new.vaccination_id
      and v.clinic_id = new.clinic_id;

    if not found then
      raise exception 'Vacina nao encontrada para o orcamento';
    end if;

    if v_vaccine_customer_id is distinct from v_quote_customer_id then
      raise exception 'Vacina selecionada pertence a outro cliente';
    end if;

    if v_quote_pet_id is not null and v_vaccine_pet_id is distinct from v_quote_pet_id then
      raise exception 'Vacina selecionada pertence a outro pet';
    end if;

    if length(btrim(coalesce(new.description, ''))) = 0 then
      new.description :=
        'Vacina: '
        || v_vaccine_name
        || case when v_vaccine_dose is not null and btrim(v_vaccine_dose) <> '' then ' - ' || v_vaccine_dose else '' end;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_quote_items_validate_context on public.quote_items;
create trigger trg_quote_items_validate_context
before insert or update of item_type, catalog_item_id, package_id, vaccination_id, quote_id, description on public.quote_items
for each row
execute function public.validate_quote_item_context();

create or replace function public.validate_grooming_appointment_catalog_items()
returns trigger
language plpgsql
as $$
declare
  v_bath_kind public.catalog_item_kind;
  v_bath_grooming_kind public.grooming_catalog_kind;
  v_trim_kind public.catalog_item_kind;
  v_trim_grooming_kind public.grooming_catalog_kind;
begin
  if new.appointment_type <> 'grooming' then
    return new;
  end if;

  if new.grooming_bath_catalog_item_id is not null then
    select kind, grooming_service_kind
    into v_bath_kind, v_bath_grooming_kind
    from public.catalog_items
    where id = new.grooming_bath_catalog_item_id
      and clinic_id = new.clinic_id;

    if not found then
      raise exception 'Item de banho nao encontrado no catalogo';
    end if;

    if v_bath_kind <> 'grooming' or v_bath_grooming_kind not in ('bath', 'bath_trim') then
      raise exception 'Item selecionado nao pode ser usado no campo de banho';
    end if;
  end if;

  if new.grooming_trim_catalog_item_id is not null then
    select kind, grooming_service_kind
    into v_trim_kind, v_trim_grooming_kind
    from public.catalog_items
    where id = new.grooming_trim_catalog_item_id
      and clinic_id = new.clinic_id;

    if not found then
      raise exception 'Item de tosa nao encontrado no catalogo';
    end if;

    if v_trim_kind <> 'grooming' or v_trim_grooming_kind not in ('trim', 'bath_trim') then
      raise exception 'Item selecionado nao pode ser usado no campo de tosa';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_appointments_validate_grooming_catalog_items on public.appointments;
create trigger trg_appointments_validate_grooming_catalog_items
before insert or update of appointment_type, grooming_bath_catalog_item_id, grooming_trim_catalog_item_id on public.appointments
for each row
execute function public.validate_grooming_appointment_catalog_items();

commit;
