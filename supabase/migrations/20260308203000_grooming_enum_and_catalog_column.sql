begin;

do $$
begin
  if not exists (
    select 1
    from pg_enum
    where enumtypid = 'public.catalog_item_kind'::regtype
      and enumlabel = 'grooming'
  ) then
    alter type public.catalog_item_kind add value 'grooming';
  end if;
end $$;

do $$
begin
  create type public.grooming_catalog_kind as enum ('bath', 'trim', 'bath_trim');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_enum
    where enumtypid = 'public.quote_item_type'::regtype
      and enumlabel = 'grooming'
  ) then
    alter type public.quote_item_type add value 'grooming';
  end if;
end $$;

alter table public.catalog_items
  add column if not exists grooming_service_kind public.grooming_catalog_kind;

commit;
