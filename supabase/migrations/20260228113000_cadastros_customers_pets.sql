begin;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'customers_full_name_not_blank'
      and conrelid = 'public.customers'::regclass
  ) then
    alter table public.customers
      add constraint customers_full_name_not_blank
      check (length(btrim(full_name)) >= 3) not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'pets_name_not_blank'
      and conrelid = 'public.pets'::regclass
  ) then
    alter table public.pets
      add constraint pets_name_not_blank
      check (length(btrim(name)) >= 2) not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'pets_species_not_blank'
      and conrelid = 'public.pets'::regclass
  ) then
    alter table public.pets
      add constraint pets_species_not_blank
      check (length(btrim(species)) >= 2) not valid;
  end if;
end $$;

create index if not exists customers_clinic_active_created_idx
  on public.customers (clinic_id, is_active, created_at desc);

create index if not exists customers_clinic_email_idx
  on public.customers (clinic_id, lower(email))
  where email is not null;

create index if not exists pets_clinic_customer_active_idx
  on public.pets (clinic_id, customer_id, is_active, created_at desc);

create index if not exists pets_clinic_species_idx
  on public.pets (clinic_id, lower(species));

update public.permissions
set
  name = 'Gestão de usuários e aprovações',
  description = 'Aprovar acessos, convidar usuários e gerenciar vínculos',
  updated_at = now()
where code = 'users.manage';

commit;
