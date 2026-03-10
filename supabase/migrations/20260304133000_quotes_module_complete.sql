begin;

-- clinics: dados comerciais e padrao de orcamento
alter table public.clinics
  add column if not exists website text,
  add column if not exists whatsapp_phone text,
  add column if not exists address_street text,
  add column if not exists address_number text,
  add column if not exists address_complement text,
  add column if not exists address_district text,
  add column if not exists address_city text,
  add column if not exists address_state text,
  add column if not exists address_zip text,
  add column if not exists logo_url text,
  add column if not exists quote_terms text,
  add column if not exists quote_footer text,
  add column if not exists default_quote_validity_days integer not null default 7;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'clinics_default_quote_validity_days_chk'
      and conrelid = 'public.clinics'::regclass
  ) then
    alter table public.clinics
      add constraint clinics_default_quote_validity_days_chk
      check (default_quote_validity_days between 1 and 365) not valid;
  end if;
end $$;

-- quotes: metadados comerciais completos
alter table public.quotes
  add column if not exists title text,
  add column if not exists expires_at date,
  add column if not exists sent_at timestamptz,
  add column if not exists approved_at timestamptz,
  add column if not exists rejected_at timestamptz,
  add column if not exists rejection_reason text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'quotes_expires_at_after_created_chk'
      and conrelid = 'public.quotes'::regclass
  ) then
    alter table public.quotes
      add constraint quotes_expires_at_after_created_chk
      check (expires_at is null or expires_at >= created_at::date) not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'quotes_rejection_reason_when_rejected_chk'
      and conrelid = 'public.quotes'::regclass
  ) then
    alter table public.quotes
      add constraint quotes_rejection_reason_when_rejected_chk
      check (status <> 'rejected' or length(btrim(coalesce(rejection_reason, ''))) >= 3) not valid;
  end if;
end $$;

create index if not exists quotes_clinic_customer_idx
  on public.quotes (clinic_id, customer_id, created_at desc);

create or replace function public.track_quote_status_metadata()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    if new.status in ('sent', 'approved', 'rejected', 'converted') then
      new.sent_at = coalesce(new.sent_at, now());
    end if;

    if new.status in ('approved', 'converted') then
      new.approved_at = coalesce(new.approved_at, now());
      new.rejected_at = null;
      new.rejection_reason = null;
    elsif new.status = 'rejected' then
      new.rejected_at = coalesce(new.rejected_at, now());
      if length(btrim(coalesce(new.rejection_reason, ''))) < 3 then
        raise exception 'Informe o motivo da rejeicao com pelo menos 3 caracteres';
      end if;
      new.approved_at = null;
    else
      new.rejected_at = null;
      new.rejection_reason = null;
      if new.status = 'draft' then
        new.sent_at = null;
        new.approved_at = null;
      end if;
    end if;

    return new;
  end if;

  if old.status is distinct from new.status then
    if new.status = 'draft' then
      new.sent_at = null;
      new.approved_at = null;
      new.rejected_at = null;
      new.rejection_reason = null;
      return new;
    end if;

    if new.status in ('sent', 'approved', 'rejected', 'converted') then
      new.sent_at = coalesce(new.sent_at, now());
    end if;

    if new.status in ('approved', 'converted') then
      new.approved_at = coalesce(new.approved_at, now());
      new.rejected_at = null;
      new.rejection_reason = null;
    elsif new.status = 'rejected' then
      new.rejected_at = coalesce(new.rejected_at, now());
      if length(btrim(coalesce(new.rejection_reason, ''))) < 3 then
        raise exception 'Informe o motivo da rejeicao com pelo menos 3 caracteres';
      end if;
      new.approved_at = null;
    else
      new.approved_at = null;
      new.rejected_at = null;
      new.rejection_reason = null;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_quotes_track_status_metadata on public.quotes;
create trigger trg_quotes_track_status_metadata
before insert or update of status, rejection_reason on public.quotes
for each row
execute function public.track_quote_status_metadata();

-- quote_items: suporte a vacina como linha de orcamento

do $$
begin
  if not exists (
    select 1
    from pg_enum
    where enumtypid = 'public.quote_item_type'::regtype
      and enumlabel = 'vaccine'
  ) then
    alter type public.quote_item_type add value 'vaccine';
  end if;
end $$;

alter table public.quote_items
  add column if not exists vaccination_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'quote_items_vaccination_clinic_fk'
      and conrelid = 'public.quote_items'::regclass
  ) then
    alter table public.quote_items
      add constraint quote_items_vaccination_clinic_fk
      foreign key (vaccination_id, clinic_id)
      references public.vaccinations (id, clinic_id)
      on delete restrict;
  end if;
end $$;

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

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'quote_items_type_fk_consistency_chk'
      and conrelid = 'public.quote_items'::regclass
  ) then
    alter table public.quote_items
      add constraint quote_items_type_fk_consistency_chk
      check (
        (
          item_type in ('product', 'service')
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
  end if;
end $$;

create index if not exists quote_items_quote_vaccination_idx
  on public.quote_items (clinic_id, quote_id, vaccination_id)
  where vaccination_id is not null;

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
  if new.item_type in ('product', 'service') then
    select kind, name
    into v_catalog_kind, v_catalog_name
    from public.catalog_items
    where id = new.catalog_item_id
      and clinic_id = new.clinic_id;

    if not found then
      raise exception 'Item de catalogo nao encontrado para o orcamento';
    end if;

    if (new.item_type = 'product' and v_catalog_kind <> 'product')
       or (new.item_type = 'service' and v_catalog_kind <> 'service') then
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

-- historico de envios de orcamento

do $$
begin
  create type public.quote_share_channel as enum ('whatsapp', 'email');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.quote_shares (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  quote_id uuid not null,
  channel public.quote_share_channel not null,
  recipient text not null,
  message text,
  delivery_status text not null default 'sent',
  sent_by uuid not null references auth.users(id),
  sent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint quote_shares_quote_clinic_fk
    foreign key (quote_id, clinic_id)
    references public.quotes(id, clinic_id)
    on delete cascade,
  constraint quote_shares_recipient_not_blank_chk
    check (length(btrim(recipient)) >= 3),
  constraint quote_shares_delivery_status_chk
    check (delivery_status in ('queued', 'sent', 'failed'))
);

create index if not exists quote_shares_quote_idx
  on public.quote_shares (clinic_id, quote_id, sent_at desc);

alter table public.quote_shares enable row level security;

drop policy if exists quote_shares_select on public.quote_shares;
drop policy if exists quote_shares_insert on public.quote_shares;
drop policy if exists quote_shares_update on public.quote_shares;
drop policy if exists quote_shares_delete on public.quote_shares;

create policy quote_shares_select
on public.quote_shares
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'quotes.read')
    or public.has_permission(clinic_id, 'quotes.write')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
);

create policy quote_shares_insert
on public.quote_shares
for insert
with check (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'quotes.write')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
);

create policy quote_shares_update
on public.quote_shares
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'quotes.write')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'quotes.write')
);

create policy quote_shares_delete
on public.quote_shares
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'quotes.write')
);

commit;
