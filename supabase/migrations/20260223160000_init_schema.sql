begin;

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

do $$
begin
  create type public.membership_status as enum ('invited', 'active', 'revoked');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.invitation_status as enum ('pending', 'accepted', 'revoked', 'expired');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.catalog_item_kind as enum ('product', 'service');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.stock_movement_type as enum ('in', 'out', 'adjustment_plus', 'adjustment_minus');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.appointment_type as enum ('consultation', 'vaccine', 'exam', 'surgery', 'grooming');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.appointment_status as enum ('scheduled', 'in_progress', 'completed', 'cancelled');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.quote_status as enum ('draft', 'sent', 'approved', 'rejected', 'converted');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.quote_item_type as enum ('product', 'service', 'package', 'reward');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.vaccination_status as enum ('scheduled', 'completed', 'overdue', 'cancelled');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.loyalty_entry_type as enum ('earn', 'redeem', 'expire', 'adjust');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.loyalty_reward_type as enum ('discount', 'service', 'voucher');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.redemption_status as enum ('applied', 'cancelled');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  is_system boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (role_id, permission_id)
);

create table if not exists public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  legal_name text,
  tax_id text,
  email text,
  phone text,
  timezone text not null default 'America/Sao_Paulo',
  business_hours jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clinic_memberships (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references public.roles(id),
  status public.membership_status not null default 'invited',
  invited_email text,
  invited_by uuid references auth.users(id),
  activated_at timestamptz,
  revoked_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, user_id)
);

create table if not exists public.clinic_invitations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  email text not null,
  role_id uuid not null references public.roles(id),
  token uuid not null default gen_random_uuid() unique,
  status public.invitation_status not null default 'pending',
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_by uuid references auth.users(id),
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists clinic_invitations_pending_idx
on public.clinic_invitations (clinic_id, lower(email))
where status = 'pending';

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  full_name text not null,
  document text,
  email text,
  phone text,
  notes text,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinic_id)
);

create index if not exists customers_clinic_name_idx on public.customers (clinic_id, full_name);

create table if not exists public.pets (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  customer_id uuid not null,
  name text not null,
  species text not null,
  breed text,
  sex text,
  birth_date date,
  weight_kg numeric(8,3),
  notes text,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinic_id),
  constraint pets_customer_clinic_fk
    foreign key (customer_id, clinic_id)
    references public.customers(id, clinic_id)
    on delete restrict
);

create index if not exists pets_clinic_name_idx on public.pets (clinic_id, name);

create table if not exists public.catalog_items (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  kind public.catalog_item_kind not null,
  sku text,
  name text not null,
  description text,
  cost_price numeric(12,2) not null default 0 check (cost_price >= 0),
  markup_percent numeric(8,2) not null default 0 check (markup_percent >= 0),
  sale_price numeric(12,2) not null default 0 check (sale_price >= 0),
  track_stock boolean not null default false,
  current_stock numeric(12,3) not null default 0,
  unit text not null default 'un',
  is_active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinic_id)
);

create unique index if not exists catalog_items_sku_idx
on public.catalog_items (clinic_id, sku)
where sku is not null;

create index if not exists catalog_items_clinic_kind_idx
on public.catalog_items (clinic_id, kind, is_active);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  catalog_item_id uuid not null,
  movement_type public.stock_movement_type not null,
  quantity numeric(12,3) not null check (quantity > 0),
  unit_cost numeric(12,2) check (unit_cost is null or unit_cost >= 0),
  reason text,
  reference_type text,
  reference_id uuid,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint stock_movements_item_clinic_fk
    foreign key (catalog_item_id, clinic_id)
    references public.catalog_items(id, clinic_id)
    on delete restrict
);

create index if not exists stock_movements_clinic_item_idx
on public.stock_movements (clinic_id, catalog_item_id, created_at desc);

create table if not exists public.packages (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  code text,
  name text not null,
  description text,
  validity_days integer check (validity_days is null or validity_days > 0),
  fixed_points_bonus integer not null default 0 check (fixed_points_bonus >= 0),
  total_price numeric(12,2) not null default 0 check (total_price >= 0),
  is_active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinic_id)
);

create unique index if not exists packages_code_idx
on public.packages (clinic_id, code)
where code is not null;

create table if not exists public.package_items (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  package_id uuid not null,
  catalog_item_id uuid not null,
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (package_id, catalog_item_id),
  constraint package_items_package_clinic_fk
    foreign key (package_id, clinic_id)
    references public.packages(id, clinic_id)
    on delete cascade,
  constraint package_items_catalog_clinic_fk
    foreign key (catalog_item_id, clinic_id)
    references public.catalog_items(id, clinic_id)
    on delete restrict
);

create index if not exists package_items_package_idx
on public.package_items (clinic_id, package_id);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  customer_id uuid not null,
  pet_id uuid not null,
  professional_id uuid references auth.users(id),
  appointment_type public.appointment_type not null,
  scheduled_start timestamptz not null,
  scheduled_end timestamptz not null,
  time_slot tstzrange generated always as (tstzrange(scheduled_start, scheduled_end, '[)')) stored,
  status public.appointment_status not null default 'scheduled',
  cancellation_reason text,
  notes text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinic_id),
  check (scheduled_end > scheduled_start),
  check (status <> 'cancelled' or cancellation_reason is not null),
  constraint appointments_customer_clinic_fk
    foreign key (customer_id, clinic_id)
    references public.customers(id, clinic_id)
    on delete restrict,
  constraint appointments_pet_clinic_fk
    foreign key (pet_id, clinic_id)
    references public.pets(id, clinic_id)
    on delete restrict
);

do $$
begin
  alter table public.appointments
    add constraint appointments_professional_no_overlap
    exclude using gist (
      clinic_id with =,
      professional_id with =,
      time_slot with &&
    )
    where (
      professional_id is not null
      and status in ('scheduled', 'in_progress')
    );
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.appointments
    add constraint appointments_pet_no_overlap
    exclude using gist (
      clinic_id with =,
      pet_id with =,
      time_slot with &&
    )
    where (
      status in ('scheduled', 'in_progress')
    );
exception
  when duplicate_object then null;
end $$;

create index if not exists appointments_clinic_status_idx
on public.appointments (clinic_id, status, scheduled_start);

create table if not exists public.appointment_status_history (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  appointment_id uuid not null,
  from_status public.appointment_status,
  to_status public.appointment_status not null,
  reason text,
  changed_by uuid not null references auth.users(id),
  changed_at timestamptz not null default now(),
  constraint appointment_status_history_appointment_fk
    foreign key (appointment_id, clinic_id)
    references public.appointments(id, clinic_id)
    on delete cascade
);

create index if not exists appointment_status_history_appointment_idx
on public.appointment_status_history (clinic_id, appointment_id, changed_at desc);

create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  quote_number bigint generated by default as identity,
  customer_id uuid not null,
  pet_id uuid,
  status public.quote_status not null default 'draft',
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  discount_total numeric(12,2) not null default 0 check (discount_total >= 0),
  loyalty_discount numeric(12,2) not null default 0 check (loyalty_discount >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  loyalty_points_redeemed integer not null default 0 check (loyalty_points_redeemed >= 0),
  notes text,
  converted_at timestamptz,
  converted_by uuid references auth.users(id),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinic_id),
  constraint quotes_customer_clinic_fk
    foreign key (customer_id, clinic_id)
    references public.customers(id, clinic_id)
    on delete restrict,
  constraint quotes_pet_clinic_fk
    foreign key (pet_id, clinic_id)
    references public.pets(id, clinic_id)
    on delete restrict
);

create index if not exists quotes_clinic_status_idx
on public.quotes (clinic_id, status, created_at desc);

create table if not exists public.quote_items (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  quote_id uuid not null,
  item_type public.quote_item_type not null,
  catalog_item_id uuid,
  package_id uuid,
  description text not null,
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  item_discount numeric(12,2) not null default 0 check (item_discount >= 0),
  line_total numeric(12,2) generated always as (greatest((quantity * unit_price) - item_discount, 0)) stored,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint quote_items_quote_clinic_fk
    foreign key (quote_id, clinic_id)
    references public.quotes(id, clinic_id)
    on delete cascade,
  constraint quote_items_catalog_clinic_fk
    foreign key (catalog_item_id, clinic_id)
    references public.catalog_items(id, clinic_id)
    on delete restrict,
  constraint quote_items_package_clinic_fk
    foreign key (package_id, clinic_id)
    references public.packages(id, clinic_id)
    on delete restrict,
  check (
    (
      item_type in ('product', 'service')
      and catalog_item_id is not null
      and package_id is null
    )
    or (
      item_type = 'package'
      and package_id is not null
      and catalog_item_id is null
    )
    or (
      item_type = 'reward'
      and catalog_item_id is null
      and package_id is null
    )
  )
);

create index if not exists quote_items_quote_idx
on public.quote_items (clinic_id, quote_id);

create table if not exists public.vaccinations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  customer_id uuid not null,
  pet_id uuid not null,
  appointment_id uuid,
  vaccine_name text not null,
  dose text,
  application_date date,
  next_due_date date,
  status public.vaccination_status not null default 'scheduled',
  batch_number text,
  manufacturer text,
  notes text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinic_id),
  unique (appointment_id),
  constraint vaccinations_customer_clinic_fk
    foreign key (customer_id, clinic_id)
    references public.customers(id, clinic_id)
    on delete restrict,
  constraint vaccinations_pet_clinic_fk
    foreign key (pet_id, clinic_id)
    references public.pets(id, clinic_id)
    on delete restrict,
  constraint vaccinations_appointment_clinic_fk
    foreign key (appointment_id, clinic_id)
    references public.appointments(id, clinic_id)
    on delete set null
);

create index if not exists vaccinations_clinic_due_idx
on public.vaccinations (clinic_id, status, next_due_date);

create table if not exists public.loyalty_rules (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade unique,
  points_factor numeric(12,4) not null default 1 check (points_factor >= 0),
  package_multiplier numeric(12,4) not null default 1.2 check (package_multiplier >= 0),
  redeem_percent_cap numeric(5,2) not null default 20 check (redeem_percent_cap >= 0 and redeem_percent_cap <= 100),
  redeem_value_per_point numeric(12,4) not null default 0.01 check (redeem_value_per_point > 0),
  expiration_days integer not null default 365 check (expiration_days > 0),
  is_active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.loyalty_accounts (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  customer_id uuid not null,
  points_balance integer not null default 0,
  lifetime_earned integer not null default 0,
  lifetime_redeemed integer not null default 0,
  lifetime_expired integer not null default 0,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, customer_id),
  unique (id, clinic_id),
  constraint loyalty_accounts_customer_clinic_fk
    foreign key (customer_id, clinic_id)
    references public.customers(id, clinic_id)
    on delete cascade
);

create table if not exists public.loyalty_ledger (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  loyalty_account_id uuid not null,
  entry_type public.loyalty_entry_type not null,
  points_delta integer not null check (points_delta <> 0),
  reason text,
  reference_type text,
  reference_id uuid,
  expires_at timestamptz,
  expired_processed_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  constraint loyalty_ledger_account_clinic_fk
    foreign key (loyalty_account_id, clinic_id)
    references public.loyalty_accounts(id, clinic_id)
    on delete cascade,
  check (
    (entry_type = 'earn' and points_delta > 0)
    or (entry_type in ('redeem', 'expire') and points_delta < 0)
    or (entry_type = 'adjust')
  )
);

create unique index if not exists loyalty_ledger_quote_earn_idx
on public.loyalty_ledger (clinic_id, reference_id)
where entry_type = 'earn' and reference_type = 'quote_conversion';

create index if not exists loyalty_ledger_account_idx
on public.loyalty_ledger (clinic_id, loyalty_account_id, created_at desc);

create table if not exists public.loyalty_rewards (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  description text,
  points_cost integer not null check (points_cost > 0),
  reward_type public.loyalty_reward_type not null,
  discount_value numeric(12,2) not null default 0 check (discount_value >= 0),
  is_active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinic_id)
);

create table if not exists public.loyalty_redemptions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  loyalty_account_id uuid not null,
  quote_id uuid,
  reward_id uuid,
  points_spent integer not null check (points_spent > 0),
  monetary_discount numeric(12,2) not null default 0 check (monetary_discount >= 0),
  status public.redemption_status not null default 'applied',
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint loyalty_redemptions_account_clinic_fk
    foreign key (loyalty_account_id, clinic_id)
    references public.loyalty_accounts(id, clinic_id)
    on delete cascade,
  constraint loyalty_redemptions_quote_clinic_fk
    foreign key (quote_id, clinic_id)
    references public.quotes(id, clinic_id)
    on delete set null,
  constraint loyalty_redemptions_reward_clinic_fk
    foreign key (reward_id, clinic_id)
    references public.loyalty_rewards(id, clinic_id)
    on delete set null
);

create index if not exists loyalty_redemptions_account_idx
on public.loyalty_redemptions (clinic_id, loyalty_account_id, created_at desc);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  actor_user_id uuid references auth.users(id),
  event_type text not null,
  entity_type text not null,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_events_clinic_event_idx
on public.audit_events (clinic_id, event_type, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.bootstrap_admin_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_role_id uuid;
begin
  select id into v_admin_role_id
  from public.roles
  where code = 'ADMIN';

  if v_admin_role_id is null then
    raise exception 'Perfil ADMIN não encontrado';
  end if;

  insert into public.clinic_memberships (
    clinic_id,
    user_id,
    role_id,
    status,
    invited_email,
    invited_by,
    activated_at,
    created_by
  )
  values (
    new.id,
    new.created_by,
    v_admin_role_id,
    'active',
    null,
    new.created_by,
    now(),
    new.created_by
  )
  on conflict (clinic_id, user_id) do update
  set
    role_id = excluded.role_id,
    status = 'active',
    activated_at = now(),
    revoked_at = null,
    updated_at = now();

  return new;
end;
$$;

create or replace function public.apply_stock_movement()
returns trigger
language plpgsql
as $$
declare
  v_delta numeric(12,3);
  v_track_stock boolean;
  v_current_stock numeric(12,3);
  v_kind public.catalog_item_kind;
begin
  select track_stock, current_stock, kind
  into v_track_stock, v_current_stock, v_kind
  from public.catalog_items
  where id = new.catalog_item_id
    and clinic_id = new.clinic_id
  for update;

  if not found then
    raise exception 'Item de catálogo não encontrado para a clínica';
  end if;

  if v_kind <> 'product' then
    raise exception 'Stock movement is only allowed for product items';
  end if;

  if not v_track_stock then
    return new;
  end if;

  v_delta := case new.movement_type
    when 'in' then new.quantity
    when 'out' then -new.quantity
    when 'adjustment_plus' then new.quantity
    when 'adjustment_minus' then -new.quantity
    else 0
  end;

  if (v_current_stock + v_delta) < 0 then
    raise exception 'Estoque insuficiente para a movimentação';
  end if;

  update public.catalog_items
  set current_stock = current_stock + v_delta,
      updated_at = now()
  where id = new.catalog_item_id
    and clinic_id = new.clinic_id;

  return new;
end;
$$;

create or replace function public.recalculate_quote_totals()
returns trigger
language plpgsql
as $$
declare
  v_quote_id uuid;
  v_subtotal numeric(12,2);
  v_item_discounts numeric(12,2);
begin
  v_quote_id := coalesce(new.quote_id, old.quote_id);

  select
    coalesce(sum(quantity * unit_price), 0),
    coalesce(sum(item_discount), 0)
  into v_subtotal, v_item_discounts
  from public.quote_items
  where quote_id = v_quote_id;

  update public.quotes
  set
    subtotal = v_subtotal,
    discount_total = v_item_discounts,
    total = greatest(v_subtotal - v_item_discounts - loyalty_discount, 0),
    updated_at = now()
  where id = v_quote_id;

  return null;
end;
$$;

create or replace function public.track_appointment_status()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.appointment_status_history (
      clinic_id,
      appointment_id,
      from_status,
      to_status,
      reason,
      changed_by
    )
    values (
      new.clinic_id,
      new.id,
      null,
      new.status,
      null,
      coalesce(auth.uid(), new.created_by)
    );
    return new;
  end if;

  if old.status is distinct from new.status then
    insert into public.appointment_status_history (
      clinic_id,
      appointment_id,
      from_status,
      to_status,
      reason,
      changed_by
    )
    values (
      new.clinic_id,
      new.id,
      old.status,
      new.status,
      new.cancellation_reason,
      coalesce(auth.uid(), new.created_by)
    );
  end if;

  return new;
end;
$$;

create or replace function public.prepare_quote_conversion()
returns trigger
language plpgsql
as $$
declare
  v_rules public.loyalty_rules%rowtype;
  v_account_id uuid;
  v_points integer;
  v_has_package boolean;
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;

  if old.status = 'converted' or new.status <> 'converted' then
    return new;
  end if;

  if new.customer_id is null then
    raise exception 'Não é possível converter orçamento sem cliente';
  end if;

  insert into public.loyalty_accounts (
    clinic_id,
    customer_id,
    created_by
  )
  values (
    new.clinic_id,
    new.customer_id,
    coalesce(auth.uid(), new.created_by)
  )
  on conflict (clinic_id, customer_id) do nothing;

  select id
  into v_account_id
  from public.loyalty_accounts
  where clinic_id = new.clinic_id
    and customer_id = new.customer_id;

  select *
  into v_rules
  from public.loyalty_rules
  where clinic_id = new.clinic_id
    and is_active = true
  limit 1;

  if found then
    select exists (
      select 1
      from public.quote_items qi
      where qi.quote_id = new.id
        and qi.item_type = 'package'
    )
    into v_has_package;

    v_points := floor(new.total * v_rules.points_factor)::integer;

    if v_has_package then
      v_points := floor(v_points * v_rules.package_multiplier)::integer;
    end if;

    if v_points > 0 then
      insert into public.loyalty_ledger (
        clinic_id,
        loyalty_account_id,
        entry_type,
        points_delta,
        reason,
        reference_type,
        reference_id,
        expires_at,
        created_by
      )
      values (
        new.clinic_id,
        v_account_id,
        'earn',
        v_points,
        'Pontos obtidos pela conversão de orçamento',
        'quote_conversion',
        new.id,
        now() + make_interval(days => v_rules.expiration_days),
        coalesce(auth.uid(), new.created_by)
      )
      on conflict do nothing;
    end if;
  end if;

  new.converted_at = coalesce(new.converted_at, now());
  new.converted_by = coalesce(new.converted_by, auth.uid(), new.created_by);

  return new;
end;
$$;

create or replace function public.loyalty_ledger_guard()
returns trigger
language plpgsql
as $$
declare
  v_balance integer;
begin
  select points_balance
  into v_balance
  from public.loyalty_accounts
  where id = new.loyalty_account_id
    and clinic_id = new.clinic_id
  for update;

  if v_balance is null then
    raise exception 'Conta de fidelidade não encontrada';
  end if;

  if new.points_delta < 0 and (v_balance + new.points_delta) < 0 then
    raise exception 'Pontos de fidelidade insuficientes';
  end if;

  return new;
end;
$$;

create or replace function public.apply_loyalty_ledger()
returns trigger
language plpgsql
as $$
begin
  update public.loyalty_accounts
  set
    points_balance = points_balance + new.points_delta,
    lifetime_earned = lifetime_earned + case when new.points_delta > 0 then new.points_delta else 0 end,
    lifetime_redeemed = lifetime_redeemed + case when new.entry_type = 'redeem' then abs(new.points_delta) else 0 end,
    lifetime_expired = lifetime_expired + case when new.entry_type = 'expire' then abs(new.points_delta) else 0 end,
    updated_at = now()
  where id = new.loyalty_account_id
    and clinic_id = new.clinic_id;

  return new;
end;
$$;

create or replace function public.prevent_ledger_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'O ledger de fidelidade é imutável';
end;
$$;

create or replace function public.redeem_loyalty_points(
  p_quote_id uuid,
  p_points integer,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quote public.quotes%rowtype;
  v_rule public.loyalty_rules%rowtype;
  v_account public.loyalty_accounts%rowtype;
  v_can_redeem boolean;
  v_max_discount numeric(12,2);
  v_requested_discount numeric(12,2);
  v_effective_discount numeric(12,2);
  v_points_to_use integer;
  v_redemption_id uuid;
begin
  if p_points <= 0 then
    raise exception 'Os pontos para resgate devem ser maiores que zero';
  end if;

  select *
  into v_quote
  from public.quotes
  where id = p_quote_id
  for update;

  if not found then
    raise exception 'Orçamento não encontrado';
  end if;

  if v_quote.customer_id is null then
    raise exception 'O orçamento não possui cliente';
  end if;

  if auth.uid() is null then
    raise exception 'Autenticação obrigatória para resgate de fidelidade';
  end if;

  select exists (
    select 1
    from public.clinic_memberships cm
    join public.role_permissions rp
      on rp.role_id = cm.role_id
    join public.permissions p
      on p.id = rp.permission_id
    where cm.clinic_id = v_quote.clinic_id
      and cm.user_id = auth.uid()
      and cm.status = 'active'
      and p.code in ('loyalty.use', 'loyalty.manage')
  )
  into v_can_redeem;

  if not v_can_redeem then
    raise exception 'Permissão negada para resgate de fidelidade';
  end if;

  select *
  into v_rule
  from public.loyalty_rules
  where clinic_id = v_quote.clinic_id
    and is_active = true
  limit 1;

  if not found then
    raise exception 'Regra de fidelidade não configurada para a clínica';
  end if;

  insert into public.loyalty_accounts (
    clinic_id,
    customer_id,
    created_by
  )
  values (
    v_quote.clinic_id,
    v_quote.customer_id,
    coalesce(auth.uid(), v_quote.created_by)
  )
  on conflict (clinic_id, customer_id) do nothing;

  select *
  into v_account
  from public.loyalty_accounts
  where clinic_id = v_quote.clinic_id
    and customer_id = v_quote.customer_id
  for update;

  if v_account.points_balance < p_points then
    raise exception 'Saldo de fidelidade insuficiente';
  end if;

  v_max_discount := round((v_quote.subtotal * v_rule.redeem_percent_cap) / 100.0, 2);
  v_requested_discount := round(p_points * v_rule.redeem_value_per_point, 2);
  v_effective_discount := least(v_max_discount, v_requested_discount, v_quote.total);

  if v_effective_discount <= 0 then
    raise exception 'No discount available for this redemption';
  end if;

  v_points_to_use := ceil(v_effective_discount / v_rule.redeem_value_per_point)::integer;

  if v_points_to_use > v_account.points_balance then
    v_points_to_use := v_account.points_balance;
  end if;

  v_effective_discount := round(v_points_to_use * v_rule.redeem_value_per_point, 2);
  v_effective_discount := least(v_effective_discount, v_max_discount, v_quote.total);

  update public.quotes
  set
    loyalty_points_redeemed = loyalty_points_redeemed + v_points_to_use,
    loyalty_discount = loyalty_discount + v_effective_discount,
    total = greatest(subtotal - discount_total - (loyalty_discount + v_effective_discount), 0),
    updated_at = now()
  where id = v_quote.id;

  insert into public.loyalty_ledger (
    clinic_id,
    loyalty_account_id,
    entry_type,
    points_delta,
    reason,
    reference_type,
    reference_id,
    created_by
  )
  values (
    v_quote.clinic_id,
    v_account.id,
    'redeem',
    -v_points_to_use,
    coalesce(p_reason, 'Pontos resgatados no orçamento'),
    'quote_redemption',
    v_quote.id,
    auth.uid()
  );

  insert into public.loyalty_redemptions (
    clinic_id,
    loyalty_account_id,
    quote_id,
    reward_id,
    points_spent,
    monetary_discount,
    status,
    created_by
  )
  values (
    v_quote.clinic_id,
    v_account.id,
    v_quote.id,
    null,
    v_points_to_use,
    v_effective_discount,
    'applied',
    coalesce(auth.uid(), v_quote.created_by)
  )
  returning id into v_redemption_id;

  return v_redemption_id;
end;
$$;

create or replace function public.expire_loyalty_points(
  p_limit integer default 1000
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
  v_expired_total integer := 0;
  v_expire_points integer;
begin
  if auth.uid() is not null and auth.role() <> 'service_role' then
    raise exception 'Apenas o service role pode executar a expiração de pontos';
  end if;

  for v_row in
    select
      la.id as loyalty_account_id,
      la.clinic_id,
      la.points_balance,
      coalesce(sum(ll.points_delta), 0)::integer as earned_to_expire
    from public.loyalty_accounts la
    join public.loyalty_ledger ll
      on ll.loyalty_account_id = la.id
      and ll.clinic_id = la.clinic_id
    where ll.entry_type = 'earn'
      and ll.expires_at is not null
      and ll.expires_at <= now()
      and ll.expired_processed_at is null
    group by la.id, la.clinic_id, la.points_balance
    limit p_limit
  loop
    v_expire_points := least(v_row.earned_to_expire, v_row.points_balance);

    if v_expire_points > 0 then
      insert into public.loyalty_ledger (
        clinic_id,
        loyalty_account_id,
        entry_type,
        points_delta,
        reason,
        reference_type,
        created_by
      )
      values (
        v_row.clinic_id,
        v_row.loyalty_account_id,
        'expire',
        -v_expire_points,
        'Expiração automática de pontos',
        'loyalty_expiration_job',
        null
      );

      v_expired_total := v_expired_total + v_expire_points;
    end if;

    update public.loyalty_ledger
    set expired_processed_at = now()
    where loyalty_account_id = v_row.loyalty_account_id
      and clinic_id = v_row.clinic_id
      and entry_type = 'earn'
      and expires_at is not null
      and expires_at <= now()
      and expired_processed_at is null;
  end loop;

  return v_expired_total;
end;
$$;

create or replace function public.seed_default_roles_permissions()
returns void
language plpgsql
as $$
declare
  v_role_code text;
  v_permission_code text;
begin
  insert into public.roles (code, name, description)
  values
    ('ADMIN', 'Administrador', 'Acesso completo à clínica e ao sistema'),
    ('RECEPCAO', 'Recepção', 'Agenda, clientes e orçamentos'),
    ('VETERINARIO', 'Veterinário', 'Atendimento clínico e vacinas'),
    ('BANHO_TOSA', 'Banho e tosa', 'Agenda e execução de banho e tosa'),
    ('FINANCEIRO', 'Financeiro', 'Comercial, indicadores e financeiro')
  on conflict (code) do update
  set
    name = excluded.name,
    description = excluded.description,
    updated_at = now();

  insert into public.permissions (code, name, description)
  values
    ('clinic.manage', 'Gestão da clínica', 'Gerenciar configurações da clínica'),
    ('users.manage', 'Gestão de usuários', 'Convidar usuários e gerenciar vínculos'),
    ('catalog.manage', 'Gestão de catálogo', 'Gerenciar produtos e serviços'),
    ('packages.manage', 'Gestão de pacotes', 'Gerenciar pacotes e itens de pacote'),
    ('agenda.read', 'Visualizar agenda', 'Visualizar agendamentos'),
    ('agenda.write', 'Editar agenda', 'Criar ou editar agendamentos'),
    ('appointments.cancel', 'Cancelar agendamentos', 'Cancelar agendamentos com motivo'),
    ('customers.read', 'Visualizar clientes', 'Visualizar clientes'),
    ('customers.write', 'Editar clientes', 'Criar e atualizar clientes'),
    ('pets.read', 'Visualizar pets', 'Visualizar pets'),
    ('pets.write', 'Editar pets', 'Criar e atualizar pets'),
    ('quotes.read', 'Visualizar orçamentos', 'Visualizar orçamentos'),
    ('quotes.write', 'Editar orçamentos', 'Criar e atualizar orçamentos'),
    ('quotes.convert', 'Converter orçamentos', 'Converter orçamentos'),
    ('vaccines.read', 'Visualizar vacinas', 'Visualizar registros de vacinação'),
    ('vaccines.write', 'Editar vacinas', 'Criar e atualizar registros de vacinação'),
    ('stock.read', 'Visualizar estoque', 'Visualizar estoque'),
    ('stock.manage', 'Gestão de estoque', 'Gerenciar movimentações de estoque'),
    ('reports.read', 'Visualizar relatórios', 'Visualizar relatórios e indicadores'),
    ('audit.read', 'Visualizar auditoria', 'Visualizar eventos sensíveis de auditoria'),
    ('loyalty.manage', 'Gestão de fidelidade', 'Configurar regras e recompensas de fidelidade'),
    ('loyalty.use', 'Utilizar fidelidade', 'Resgatar ou aplicar pontos de fidelidade'),
    ('finance.read', 'Visualizar financeiro', 'Visualizar dados financeiros')
  on conflict (code) do update
  set
    name = excluded.name,
    description = excluded.description,
    updated_at = now();

  for v_role_code, v_permission_code in
    select *
    from (values
      ('ADMIN', 'clinic.manage'),
      ('ADMIN', 'users.manage'),
      ('ADMIN', 'catalog.manage'),
      ('ADMIN', 'packages.manage'),
      ('ADMIN', 'agenda.read'),
      ('ADMIN', 'agenda.write'),
      ('ADMIN', 'appointments.cancel'),
      ('ADMIN', 'customers.read'),
      ('ADMIN', 'customers.write'),
      ('ADMIN', 'pets.read'),
      ('ADMIN', 'pets.write'),
      ('ADMIN', 'quotes.read'),
      ('ADMIN', 'quotes.write'),
      ('ADMIN', 'quotes.convert'),
      ('ADMIN', 'vaccines.read'),
      ('ADMIN', 'vaccines.write'),
      ('ADMIN', 'stock.read'),
      ('ADMIN', 'stock.manage'),
      ('ADMIN', 'reports.read'),
      ('ADMIN', 'audit.read'),
      ('ADMIN', 'loyalty.manage'),
      ('ADMIN', 'loyalty.use'),
      ('ADMIN', 'finance.read'),
      ('RECEPCAO', 'agenda.read'),
      ('RECEPCAO', 'agenda.write'),
      ('RECEPCAO', 'appointments.cancel'),
      ('RECEPCAO', 'customers.read'),
      ('RECEPCAO', 'customers.write'),
      ('RECEPCAO', 'pets.read'),
      ('RECEPCAO', 'pets.write'),
      ('RECEPCAO', 'quotes.read'),
      ('RECEPCAO', 'quotes.write'),
      ('RECEPCAO', 'quotes.convert'),
      ('RECEPCAO', 'loyalty.use'),
      ('VETERINARIO', 'agenda.read'),
      ('VETERINARIO', 'agenda.write'),
      ('VETERINARIO', 'customers.read'),
      ('VETERINARIO', 'pets.read'),
      ('VETERINARIO', 'quotes.read'),
      ('VETERINARIO', 'vaccines.read'),
      ('VETERINARIO', 'vaccines.write'),
      ('BANHO_TOSA', 'agenda.read'),
      ('BANHO_TOSA', 'agenda.write'),
      ('BANHO_TOSA', 'customers.read'),
      ('BANHO_TOSA', 'pets.read'),
      ('FINANCEIRO', 'quotes.read'),
      ('FINANCEIRO', 'quotes.write'),
      ('FINANCEIRO', 'quotes.convert'),
      ('FINANCEIRO', 'reports.read'),
      ('FINANCEIRO', 'finance.read'),
      ('FINANCEIRO', 'loyalty.use')
    ) as t(role_code, permission_code)
  loop
    insert into public.role_permissions (role_id, permission_id)
    select r.id, p.id
    from public.roles r
    join public.permissions p
      on p.code = v_permission_code
    where r.code = v_role_code
    on conflict do nothing;
  end loop;
end;
$$;

create or replace function public.is_active_member(p_clinic_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.clinic_memberships cm
    where cm.clinic_id = p_clinic_id
      and cm.user_id = auth.uid()
      and cm.status = 'active'
  );
$$;

create or replace function public.has_permission(
  p_clinic_id uuid,
  p_permission_code text
)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.clinic_memberships cm
    join public.role_permissions rp
      on rp.role_id = cm.role_id
    join public.permissions p
      on p.id = rp.permission_id
    where cm.clinic_id = p_clinic_id
      and cm.user_id = auth.uid()
      and cm.status = 'active'
      and p.code = p_permission_code
  );
$$;

create or replace function public.guard_quote_conversion_permission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and old.status is distinct from new.status
     and new.status = 'converted'
     and auth.uid() is not null then
    if not public.has_permission(new.clinic_id, 'quotes.convert') then
      raise exception 'Permissão negada para conversão de orçamento';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_clinics_bootstrap_admin
after insert on public.clinics
for each row
execute function public.bootstrap_admin_membership();

create trigger trg_stock_movements_apply
before insert on public.stock_movements
for each row
execute function public.apply_stock_movement();

create trigger trg_quote_items_recalc_insert
after insert on public.quote_items
for each row
execute function public.recalculate_quote_totals();

create trigger trg_quote_items_recalc_update
after update on public.quote_items
for each row
execute function public.recalculate_quote_totals();

create trigger trg_quote_items_recalc_delete
after delete on public.quote_items
for each row
execute function public.recalculate_quote_totals();

create trigger trg_quotes_guard_conversion_permission
before update on public.quotes
for each row
execute function public.guard_quote_conversion_permission();

create trigger trg_quotes_prepare_conversion
before update on public.quotes
for each row
execute function public.prepare_quote_conversion();

create trigger trg_appointments_status_insert
after insert on public.appointments
for each row
execute function public.track_appointment_status();

create trigger trg_appointments_status_update
after update on public.appointments
for each row
execute function public.track_appointment_status();

create trigger trg_loyalty_ledger_guard
before insert on public.loyalty_ledger
for each row
execute function public.loyalty_ledger_guard();

create trigger trg_loyalty_ledger_apply
after insert on public.loyalty_ledger
for each row
execute function public.apply_loyalty_ledger();

create trigger trg_loyalty_ledger_immutable_update
before update on public.loyalty_ledger
for each row
execute function public.prevent_ledger_mutation();

create trigger trg_loyalty_ledger_immutable_delete
before delete on public.loyalty_ledger
for each row
execute function public.prevent_ledger_mutation();

create trigger trg_roles_updated_at
before update on public.roles
for each row
execute function public.set_updated_at();

create trigger trg_permissions_updated_at
before update on public.permissions
for each row
execute function public.set_updated_at();

create trigger trg_clinics_updated_at
before update on public.clinics
for each row
execute function public.set_updated_at();

create trigger trg_clinic_memberships_updated_at
before update on public.clinic_memberships
for each row
execute function public.set_updated_at();

create trigger trg_clinic_invitations_updated_at
before update on public.clinic_invitations
for each row
execute function public.set_updated_at();

create trigger trg_customers_updated_at
before update on public.customers
for each row
execute function public.set_updated_at();

create trigger trg_pets_updated_at
before update on public.pets
for each row
execute function public.set_updated_at();

create trigger trg_catalog_items_updated_at
before update on public.catalog_items
for each row
execute function public.set_updated_at();

create trigger trg_packages_updated_at
before update on public.packages
for each row
execute function public.set_updated_at();

create trigger trg_package_items_updated_at
before update on public.package_items
for each row
execute function public.set_updated_at();

create trigger trg_appointments_updated_at
before update on public.appointments
for each row
execute function public.set_updated_at();

create trigger trg_quotes_updated_at
before update on public.quotes
for each row
execute function public.set_updated_at();

create trigger trg_quote_items_updated_at
before update on public.quote_items
for each row
execute function public.set_updated_at();

create trigger trg_vaccinations_updated_at
before update on public.vaccinations
for each row
execute function public.set_updated_at();

create trigger trg_loyalty_rules_updated_at
before update on public.loyalty_rules
for each row
execute function public.set_updated_at();

create trigger trg_loyalty_accounts_updated_at
before update on public.loyalty_accounts
for each row
execute function public.set_updated_at();

create trigger trg_loyalty_rewards_updated_at
before update on public.loyalty_rewards
for each row
execute function public.set_updated_at();

create trigger trg_loyalty_redemptions_updated_at
before update on public.loyalty_redemptions
for each row
execute function public.set_updated_at();

select public.seed_default_roles_permissions();

drop function public.seed_default_roles_permissions();

commit;
