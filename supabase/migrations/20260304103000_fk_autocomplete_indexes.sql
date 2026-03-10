begin;

create extension if not exists pg_trgm with schema extensions;

create index if not exists customers_clinic_active_name_idx
  on public.customers (clinic_id, is_active, full_name);

create index if not exists customers_full_name_trgm_idx
  on public.customers using gin (lower(full_name) extensions.gin_trgm_ops);

create index if not exists customers_email_trgm_idx
  on public.customers using gin (lower(email) extensions.gin_trgm_ops)
  where email is not null;

create index if not exists customers_phone_trgm_idx
  on public.customers using gin (lower(phone) extensions.gin_trgm_ops)
  where phone is not null;

create index if not exists pets_clinic_active_name_idx
  on public.pets (clinic_id, is_active, name);

create index if not exists pets_name_trgm_idx
  on public.pets using gin (lower(name) extensions.gin_trgm_ops);

create index if not exists pets_species_trgm_idx
  on public.pets using gin (lower(species) extensions.gin_trgm_ops);

create index if not exists packages_clinic_active_name_idx
  on public.packages (clinic_id, is_active, name);

create index if not exists packages_name_trgm_idx
  on public.packages using gin (lower(name) extensions.gin_trgm_ops);

create index if not exists packages_code_trgm_idx
  on public.packages using gin (lower(code) extensions.gin_trgm_ops)
  where code is not null;

create index if not exists catalog_items_clinic_active_name_idx
  on public.catalog_items (clinic_id, is_active, name);

create index if not exists catalog_items_name_trgm_idx
  on public.catalog_items using gin (lower(name) extensions.gin_trgm_ops);

create index if not exists catalog_items_sku_trgm_idx
  on public.catalog_items using gin (lower(sku) extensions.gin_trgm_ops)
  where sku is not null;

commit;
