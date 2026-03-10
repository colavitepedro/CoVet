begin;

alter table public.appointments
  add column if not exists grooming_service_mode text,
  add column if not exists grooming_bath_catalog_item_id uuid,
  add column if not exists grooming_bath_label text,
  add column if not exists grooming_bath_price numeric(12,2),
  add column if not exists grooming_trim_catalog_item_id uuid,
  add column if not exists grooming_trim_label text,
  add column if not exists grooming_trim_price numeric(12,2);

with legacy_source as (
  select
    id,
    clinic_id,
    split_part(replace(notes, E'\r\n', E'\n'), E'\n', 1) as first_line,
    nullif(
      btrim(
        regexp_replace(
          replace(notes, E'\r\n', E'\n'),
          E'^\\[\\[covet:grooming\\]\\][^\\n]*(\\n|$)',
          '',
          'n'
        )
      ),
      ''
    ) as freeform_notes
  from public.appointments
  where appointment_type = 'grooming'
    and notes like '[[covet:grooming]]%'
    and grooming_service_mode is null
),
parsed as (
  select
    id,
    clinic_id,
    freeform_notes,
    substr(first_line, char_length('[[covet:grooming]]') + 1)::jsonb as meta
  from legacy_source
),
expanded as (
  select
    parsed.id,
    parsed.clinic_id,
    parsed.freeform_notes,
    case parsed.meta->>'mode'
      when 'bath' then 'bath'
      when 'trim' then 'trim'
      else 'bath_trim'
    end as mode,
    max(case when selection->>'kind' = 'bath' then nullif(selection->>'catalogItemId', '') end) as bath_catalog_item_id,
    max(case when selection->>'kind' = 'bath' then nullif(selection->>'label', '') end) as bath_label,
    max(case when selection->>'kind' = 'bath' then nullif(selection->>'unitPrice', '') end) as bath_price,
    max(case when selection->>'kind' = 'trim' then nullif(selection->>'catalogItemId', '') end) as trim_catalog_item_id,
    max(case when selection->>'kind' = 'trim' then nullif(selection->>'label', '') end) as trim_label,
    max(case when selection->>'kind' = 'trim' then nullif(selection->>'unitPrice', '') end) as trim_price
  from parsed
  left join lateral jsonb_array_elements(coalesce(parsed.meta->'selections', '[]'::jsonb)) as selection on true
  group by parsed.id, parsed.clinic_id, parsed.freeform_notes, parsed.meta
)
update public.appointments as appointment
set
  grooming_service_mode = expanded.mode,
  grooming_bath_catalog_item_id = expanded.bath_catalog_item_id::uuid,
  grooming_bath_label = expanded.bath_label,
  grooming_bath_price = round(expanded.bath_price::numeric, 2),
  grooming_trim_catalog_item_id = expanded.trim_catalog_item_id::uuid,
  grooming_trim_label = expanded.trim_label,
  grooming_trim_price = round(expanded.trim_price::numeric, 2),
  notes = expanded.freeform_notes
from expanded
where appointment.id = expanded.id
  and appointment.clinic_id = expanded.clinic_id;

do $$
begin
  alter table public.appointments
    add constraint appointments_grooming_mode_valid_chk
    check (
      grooming_service_mode is null
      or grooming_service_mode in ('bath', 'trim', 'bath_trim')
    );
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.appointments
    add constraint appointments_grooming_bath_price_non_negative_chk
    check (
      grooming_bath_price is null
      or grooming_bath_price >= 0
    );
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.appointments
    add constraint appointments_grooming_trim_price_non_negative_chk
    check (
      grooming_trim_price is null
      or grooming_trim_price >= 0
    );
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.appointments
    add constraint appointments_grooming_non_grooming_fields_empty_chk
    check (
      appointment_type = 'grooming'
      or (
        grooming_service_mode is null
        and grooming_bath_catalog_item_id is null
        and grooming_bath_label is null
        and grooming_bath_price is null
        and grooming_trim_catalog_item_id is null
        and grooming_trim_label is null
        and grooming_trim_price is null
      )
    );
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.appointments
    add constraint appointments_grooming_fields_valid_chk
    check (
      appointment_type <> 'grooming'
      or (
        (
          grooming_service_mode is null
          and grooming_bath_catalog_item_id is null
          and grooming_bath_label is null
          and grooming_bath_price is null
          and grooming_trim_catalog_item_id is null
          and grooming_trim_label is null
          and grooming_trim_price is null
        )
        or (
          grooming_service_mode in ('bath', 'trim', 'bath_trim')
          and (
            (
              grooming_service_mode in ('bath', 'bath_trim')
              and grooming_bath_catalog_item_id is not null
              and grooming_bath_label is not null
              and grooming_bath_price is not null
            )
            or (
              grooming_service_mode = 'trim'
              and grooming_bath_catalog_item_id is null
              and grooming_bath_label is null
              and grooming_bath_price is null
            )
          )
          and (
            (
              grooming_service_mode in ('trim', 'bath_trim')
              and grooming_trim_catalog_item_id is not null
              and grooming_trim_label is not null
              and grooming_trim_price is not null
            )
            or (
              grooming_service_mode = 'bath'
              and grooming_trim_catalog_item_id is null
              and grooming_trim_label is null
              and grooming_trim_price is null
            )
          )
        )
      )
    );
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.appointments
    add constraint appointments_grooming_bath_item_fk
    foreign key (grooming_bath_catalog_item_id, clinic_id)
    references public.catalog_items(id, clinic_id)
    on delete restrict;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.appointments
    add constraint appointments_grooming_trim_item_fk
    foreign key (grooming_trim_catalog_item_id, clinic_id)
    references public.catalog_items(id, clinic_id)
    on delete restrict;
exception
  when duplicate_object then null;
end $$;

create index if not exists appointments_clinic_type_start_idx
on public.appointments (clinic_id, appointment_type, scheduled_start);

commit;
