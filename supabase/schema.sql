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
  create type public.catalog_item_kind as enum ('product', 'service', 'grooming');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.grooming_catalog_kind as enum ('bath', 'trim', 'bath_trim');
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
  create type public.quote_item_type as enum ('product', 'service', 'grooming', 'package', 'reward');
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

do $$
begin
  create type public.customer_package_status as enum ('active', 'paused', 'completed', 'cancelled');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.exam_status as enum ('requested', 'collected', 'processing', 'completed', 'cancelled');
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
  theme_id text not null default 'oceano',
  timezone text not null default 'America/Sao_Paulo',
  business_hours jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clinic_role_permissions (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  is_enabled boolean not null,
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (clinic_id, role_id, permission_id)
);

create index if not exists clinic_role_permissions_clinic_role_idx
on public.clinic_role_permissions (clinic_id, role_id, permission_id);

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
  loyalty_rule_id uuid,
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
create index if not exists customers_clinic_loyalty_rule_idx on public.customers (clinic_id, loyalty_rule_id);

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
  grooming_service_kind public.grooming_catalog_kind,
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
  unique (id, clinic_id),
  constraint catalog_items_grooming_kind_chk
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
    )
);

create unique index if not exists catalog_items_sku_idx
on public.catalog_items (clinic_id, sku)
where sku is not null;

create index if not exists catalog_items_clinic_kind_idx
on public.catalog_items (clinic_id, kind, is_active);

create index if not exists catalog_items_clinic_grooming_kind_idx
on public.catalog_items (clinic_id, kind, grooming_service_kind, is_active)
where kind = 'grooming';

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

create table if not exists public.customer_packages (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  customer_id uuid not null,
  package_id uuid not null,
  status public.customer_package_status not null default 'active',
  assigned_at timestamptz not null default now(),
  start_date date not null default current_date,
  expires_at date,
  completed_at timestamptz,
  cancelled_at timestamptz,
  notes text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinic_id),
  constraint customer_packages_customer_clinic_fk
    foreign key (customer_id, clinic_id)
    references public.customers(id, clinic_id)
    on delete restrict,
  constraint customer_packages_package_clinic_fk
    foreign key (package_id, clinic_id)
    references public.packages(id, clinic_id)
    on delete restrict,
  constraint customer_packages_expires_after_start_chk
    check (expires_at is null or expires_at >= start_date),
  constraint customer_packages_status_consistency_chk
    check (
      (status in ('active', 'paused') and completed_at is null and cancelled_at is null)
      or (status = 'completed' and completed_at is not null and cancelled_at is null)
      or (status = 'cancelled' and cancelled_at is not null and completed_at is null)
    )
);

create index if not exists customer_packages_customer_status_idx
on public.customer_packages (clinic_id, customer_id, status, assigned_at desc);

create index if not exists customer_packages_package_idx
on public.customer_packages (clinic_id, package_id, assigned_at desc);

create unique index if not exists customer_packages_customer_package_open_idx
on public.customer_packages (clinic_id, customer_id, package_id)
where status in ('active', 'paused');

create table if not exists public.exam_orders (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  customer_id uuid not null,
  pet_id uuid not null,
  appointment_id uuid,
  exam_name text not null,
  exam_category text,
  laboratory_name text,
  requested_date date not null default current_date,
  collection_date date,
  result_due_date date,
  result_date date,
  status public.exam_status not null default 'requested',
  result_summary text,
  notes text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinic_id),
  constraint exam_orders_customer_clinic_fk
    foreign key (customer_id, clinic_id)
    references public.customers(id, clinic_id)
    on delete restrict,
  constraint exam_orders_pet_clinic_fk
    foreign key (pet_id, clinic_id)
    references public.pets(id, clinic_id)
    on delete restrict,
  constraint exam_orders_appointment_clinic_fk
    foreign key (appointment_id, clinic_id)
    references public.appointments(id, clinic_id)
    on delete set null,
  constraint exam_orders_result_after_request_chk
    check (result_date is null or result_date >= requested_date)
);

create index if not exists exam_orders_clinic_status_idx
on public.exam_orders (clinic_id, status, requested_date desc);

create index if not exists exam_orders_clinic_pet_idx
on public.exam_orders (clinic_id, pet_id, requested_date desc);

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
    grooming_service_mode text
      check (grooming_service_mode is null or grooming_service_mode in ('bath', 'trim', 'bath_trim')),
    grooming_bath_catalog_item_id uuid,
    grooming_bath_label text,
    grooming_bath_price numeric(12,2)
      check (grooming_bath_price is null or grooming_bath_price >= 0),
    grooming_trim_catalog_item_id uuid,
    grooming_trim_label text,
    grooming_trim_price numeric(12,2)
      check (grooming_trim_price is null or grooming_trim_price >= 0),
    created_by uuid not null references auth.users(id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (id, clinic_id),
    check (scheduled_end > scheduled_start),
    check (status <> 'cancelled' or cancellation_reason is not null),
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
    ),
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
    ),
    constraint appointments_customer_clinic_fk
      foreign key (customer_id, clinic_id)
      references public.customers(id, clinic_id)
      on delete restrict,
    constraint appointments_pet_clinic_fk
      foreign key (pet_id, clinic_id)
      references public.pets(id, clinic_id)
      on delete restrict,
    constraint appointments_grooming_bath_item_fk
      foreign key (grooming_bath_catalog_item_id, clinic_id)
      references public.catalog_items(id, clinic_id)
      on delete restrict,
    constraint appointments_grooming_trim_item_fk
      foreign key (grooming_trim_catalog_item_id, clinic_id)
      references public.catalog_items(id, clinic_id)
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

  create index if not exists appointments_clinic_type_start_idx
  on public.appointments (clinic_id, appointment_type, scheduled_start);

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

create table if not exists public.appointment_clinical_notes (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  appointment_id uuid not null,
  note_type text not null default 'evolution',
  note text not null,
  is_private boolean not null default false,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinic_id),
  constraint appointment_clinical_notes_appointment_clinic_fk
    foreign key (appointment_id, clinic_id)
    references public.appointments(id, clinic_id)
    on delete cascade,
  constraint appointment_clinical_notes_note_length_chk
    check (char_length(trim(note)) >= 3)
);

create index if not exists appointment_clinical_notes_appointment_idx
on public.appointment_clinical_notes (clinic_id, appointment_id, created_at desc);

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
      item_type in ('product', 'service', 'grooming')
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

create index if not exists vaccinations_clinic_pet_status_idx
on public.vaccinations (clinic_id, pet_id, status, next_due_date);

create table if not exists public.loyalty_rules (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  points_factor numeric(12,4) not null default 1 check (points_factor >= 0),
  package_multiplier numeric(12,4) not null default 1.2 check (package_multiplier >= 0),
  redeem_percent_cap numeric(5,2) not null default 20 check (redeem_percent_cap >= 0 and redeem_percent_cap <= 100),
  redeem_value_per_point numeric(12,4) not null default 0.01 check (redeem_value_per_point > 0),
  expiration_days integer not null default 365 check (expiration_days > 0),
  is_active boolean not null default true,
  is_default boolean not null default false,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinic_id)
);

create unique index if not exists loyalty_rules_clinic_name_idx
on public.loyalty_rules (clinic_id, name);

create unique index if not exists loyalty_rules_default_idx
on public.loyalty_rules (clinic_id)
where is_default;

alter table public.customers
  drop constraint if exists customers_loyalty_rule_clinic_fk;

alter table public.customers
  add constraint customers_loyalty_rule_clinic_fk
    foreign key (loyalty_rule_id, clinic_id)
    references public.loyalty_rules(id, clinic_id)
    on delete set null;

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

create or replace function public.audit_appointment_clinical_notes_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_events (
      clinic_id,
      actor_user_id,
      event_type,
      entity_type,
      entity_id,
      payload
    )
    values (
      new.clinic_id,
      coalesce(auth.uid(), new.created_by),
      'clinical_note.created',
      'appointment_clinical_note',
      new.id,
      jsonb_build_object(
        'appointment_id', new.appointment_id,
        'note_type', new.note_type,
        'is_private', new.is_private
      )
    );
    return new;
  end if;

  if old.note is distinct from new.note
     or old.note_type is distinct from new.note_type
     or old.is_private is distinct from new.is_private then
    insert into public.audit_events (
      clinic_id,
      actor_user_id,
      event_type,
      entity_type,
      entity_id,
      payload
    )
    values (
      new.clinic_id,
      coalesce(auth.uid(), new.created_by),
      'clinical_note.updated',
      'appointment_clinical_note',
      new.id,
      jsonb_build_object(
        'appointment_id', new.appointment_id,
        'note_type', new.note_type,
        'is_private', new.is_private
      )
    );
  end if;

  return new;
end;
$$;

create or replace function public.audit_vaccinations_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_events (
      clinic_id,
      actor_user_id,
      event_type,
      entity_type,
      entity_id,
      payload
    )
    values (
      new.clinic_id,
      coalesce(auth.uid(), new.created_by),
      'vaccination.created',
      'vaccination',
      new.id,
      jsonb_build_object(
        'status', new.status,
        'vaccine_name', new.vaccine_name,
        'pet_id', new.pet_id,
        'customer_id', new.customer_id
      )
    );
    return new;
  end if;

  if old.status is distinct from new.status then
    insert into public.audit_events (
      clinic_id,
      actor_user_id,
      event_type,
      entity_type,
      entity_id,
      payload
    )
    values (
      new.clinic_id,
      coalesce(auth.uid(), new.created_by),
      'vaccination.status_changed',
      'vaccination',
      new.id,
      jsonb_build_object(
        'from_status', old.status,
        'to_status', new.status,
        'application_date', new.application_date,
        'next_due_date', new.next_due_date
      )
    );
  end if;

  return new;
end;
$$;

create or replace function public.audit_exam_orders_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_events (
      clinic_id,
      actor_user_id,
      event_type,
      entity_type,
      entity_id,
      payload
    )
    values (
      new.clinic_id,
      coalesce(auth.uid(), new.created_by),
      'exam.created',
      'exam_order',
      new.id,
      jsonb_build_object(
        'status', new.status,
        'exam_name', new.exam_name,
        'pet_id', new.pet_id,
        'customer_id', new.customer_id
      )
    );
    return new;
  end if;

  if old.status is distinct from new.status then
    insert into public.audit_events (
      clinic_id,
      actor_user_id,
      event_type,
      entity_type,
      entity_id,
      payload
    )
    values (
      new.clinic_id,
      coalesce(auth.uid(), new.created_by),
      'exam.status_changed',
      'exam_order',
      new.id,
      jsonb_build_object(
        'from_status', old.status,
        'to_status', new.status,
        'result_date', new.result_date
      )
    );
  end if;

  return new;
end;
$$;

create or replace function public.resolve_customer_loyalty_rule(
  p_clinic_id uuid,
  p_customer_id uuid
)
returns public.loyalty_rules
language plpgsql
stable
set search_path = public
as $$
declare
  v_assigned_rule_id uuid;
  v_rule public.loyalty_rules%rowtype;
begin
  select loyalty_rule_id
  into v_assigned_rule_id
  from public.customers
  where clinic_id = p_clinic_id
    and id = p_customer_id
  limit 1;

  if v_assigned_rule_id is not null then
    select *
    into v_rule
    from public.loyalty_rules
    where clinic_id = p_clinic_id
      and id = v_assigned_rule_id
      and is_active = true
    limit 1;

    if found then
      return v_rule;
    end if;
  end if;

  select *
  into v_rule
  from public.loyalty_rules
  where clinic_id = p_clinic_id
    and is_default = true
    and is_active = true
  order by created_at asc
  limit 1;

  return v_rule;
end;
$$;

create or replace function public.set_default_loyalty_rule(
  p_rule_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_rule public.loyalty_rules%rowtype;
  v_can_manage boolean;
begin
  if v_actor is null then
    raise exception 'Autenticacao obrigatoria para definir regra padrao';
  end if;

  select *
  into v_rule
  from public.loyalty_rules
  where id = p_rule_id
  limit 1;

  if not found then
    raise exception 'Regra de fidelidade nao encontrada';
  end if;

  select exists (
    select 1
    from public.clinic_memberships cm
    join public.role_permissions rp
      on rp.role_id = cm.role_id
    join public.permissions p
      on p.id = rp.permission_id
    where cm.clinic_id = v_rule.clinic_id
      and cm.user_id = v_actor
      and cm.status = 'active'
      and p.code = 'loyalty.manage'
  )
  into v_can_manage;

  if not v_can_manage then
    raise exception 'Permissao negada para definir regra padrao';
  end if;

  if not v_rule.is_active then
    raise exception 'A regra padrao precisa estar ativa';
  end if;

  update public.loyalty_rules
  set
    is_default = (id = v_rule.id),
    updated_at = now()
  where clinic_id = v_rule.clinic_id;

  return v_rule.id;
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
  from public.resolve_customer_loyalty_rule(new.clinic_id, new.customer_id);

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
  from public.resolve_customer_loyalty_rule(v_quote.clinic_id, v_quote.customer_id);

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
    raise exception 'Nenhum desconto disponivel para este resgate';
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

create or replace function public.adjust_loyalty_points(
  p_customer_id uuid,
  p_points integer,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_customer public.customers%rowtype;
  v_account public.loyalty_accounts%rowtype;
  v_rule public.loyalty_rules%rowtype;
  v_reason text;
  v_expires_at timestamptz;
  v_ledger_id uuid;
begin
  if v_actor is null then
    raise exception 'Autenticacao obrigatoria para ajuste manual de fidelidade';
  end if;

  if p_customer_id is null then
    raise exception 'Cliente obrigatorio para ajuste manual de fidelidade';
  end if;

  if p_points <= 0 then
    raise exception 'Os pontos adicionados devem ser maiores que zero';
  end if;

  select *
  into v_customer
  from public.customers
  where id = p_customer_id
  for update;

  if not found then
    raise exception 'Cliente nao encontrado';
  end if;

  if not exists (
    select 1
    from public.clinic_memberships cm
    join public.roles r
      on r.id = cm.role_id
    where cm.clinic_id = v_customer.clinic_id
      and cm.user_id = v_actor
      and cm.status = 'active'
      and r.code = 'ADMIN'
  ) then
    raise exception 'Permissao negada para ajuste manual de fidelidade';
  end if;

  select *
  into v_rule
  from public.resolve_customer_loyalty_rule(v_customer.clinic_id, v_customer.id);

  if found then
    v_expires_at := now() + make_interval(days => v_rule.expiration_days);
  end if;

  insert into public.loyalty_accounts (
    clinic_id,
    customer_id,
    created_by
  )
  values (
    v_customer.clinic_id,
    v_customer.id,
    v_actor
  )
  on conflict (clinic_id, customer_id) do nothing;

  select *
  into v_account
  from public.loyalty_accounts
  where clinic_id = v_customer.clinic_id
    and customer_id = v_customer.id
  for update;

  v_reason := nullif(btrim(p_reason), '');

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
    v_customer.clinic_id,
    v_account.id,
    'adjust',
    p_points,
    coalesce(v_reason, 'Credito manual de fidelidade'),
    'manual_loyalty_adjustment',
    v_customer.id,
    v_expires_at,
    v_actor
  )
  returning id into v_ledger_id;

  insert into public.audit_events (
    clinic_id,
    actor_user_id,
    event_type,
    entity_type,
    entity_id,
    payload
  )
  values (
    v_customer.clinic_id,
    v_actor,
    'loyalty.adjustment_created',
    'loyalty_ledger',
    v_ledger_id,
    jsonb_strip_nulls(
      jsonb_build_object(
        'customer_id', v_customer.id,
        'points_delta', p_points,
        'reason', coalesce(v_reason, 'Credito manual de fidelidade'),
        'balance_after', v_account.points_balance + p_points,
        'expires_at', v_expires_at
      )
    )
  );

  return v_ledger_id;
end;
$$;

revoke all on function public.adjust_loyalty_points(uuid, integer, text) from public;
grant execute on function public.adjust_loyalty_points(uuid, integer, text) to authenticated;
revoke all on function public.set_default_loyalty_rule(uuid) from public;
grant execute on function public.set_default_loyalty_rule(uuid) to authenticated;
revoke all on function public.set_clinic_role_permission(uuid, uuid, text, boolean) from public;
grant execute on function public.set_clinic_role_permission(uuid, uuid, text, boolean) to authenticated;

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
    ('exams.read', 'Visualizar exames', 'Visualizar solicitações e status de exames'),
    ('exams.write', 'Editar exames', 'Criar e atualizar solicitações de exames'),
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
      ('ADMIN', 'exams.read'),
      ('ADMIN', 'exams.write'),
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
      ('RECEPCAO', 'exams.read'),
      ('RECEPCAO', 'exams.write'),
      ('RECEPCAO', 'loyalty.use'),
      ('VETERINARIO', 'agenda.read'),
      ('VETERINARIO', 'agenda.write'),
      ('VETERINARIO', 'customers.read'),
      ('VETERINARIO', 'pets.read'),
      ('VETERINARIO', 'quotes.read'),
      ('VETERINARIO', 'vaccines.read'),
      ('VETERINARIO', 'vaccines.write'),
      ('VETERINARIO', 'exams.read'),
      ('VETERINARIO', 'exams.write'),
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
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enabled boolean;
begin
  select coalesce(crp.is_enabled, rp.permission_id is not null, false)
  into v_enabled
  from public.clinic_memberships cm
  join public.permissions p
    on p.code = p_permission_code
  left join public.role_permissions rp
    on rp.role_id = cm.role_id
   and rp.permission_id = p.id
  left join public.clinic_role_permissions crp
    on crp.clinic_id = cm.clinic_id
   and crp.role_id = cm.role_id
   and crp.permission_id = p.id
  where cm.clinic_id = p_clinic_id
    and cm.user_id = auth.uid()
    and cm.status = 'active'
  limit 1;

  return coalesce(v_enabled, false);
end;
$$;

create or replace function public.set_clinic_role_permission(
  p_clinic_id uuid,
  p_role_id uuid,
  p_permission_code text,
  p_enabled boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.roles%rowtype;
  v_permission public.permissions%rowtype;
  v_base_enabled boolean := false;
  v_previous_override boolean;
  v_previous_effective boolean := false;
begin
  if v_actor is null then
    raise exception 'Autenticação obrigatória para editar permissões';
  end if;

  if p_clinic_id is null or p_role_id is null or nullif(btrim(p_permission_code), '') is null then
    raise exception 'Clínica, papel e permissão são obrigatórios';
  end if;

  if not public.has_permission(p_clinic_id, 'users.manage') then
    raise exception 'Permissão negada para editar permissões desta clínica';
  end if;

  select *
  into v_role
  from public.roles
  where id = p_role_id
  limit 1;

  if not found then
    raise exception 'Papel nao encontrado';
  end if;

  select *
  into v_permission
  from public.permissions
  where code = p_permission_code
  limit 1;

  if not found then
    raise exception 'Permissão não encontrada';
  end if;

  if v_role.code = 'ADMIN' and p_permission_code in ('clinic.manage', 'users.manage') and p_enabled = false then
    raise exception 'Os acessos principais do administrador não podem ser removidos';
  end if;

  select exists (
    select 1
    from public.role_permissions
    where role_id = p_role_id
      and permission_id = v_permission.id
  )
  into v_base_enabled;

  select is_enabled
  into v_previous_override
  from public.clinic_role_permissions
  where clinic_id = p_clinic_id
    and role_id = p_role_id
    and permission_id = v_permission.id;

  v_previous_effective := coalesce(v_previous_override, v_base_enabled, false);

  if p_enabled = v_base_enabled then
    delete from public.clinic_role_permissions
    where clinic_id = p_clinic_id
      and role_id = p_role_id
      and permission_id = v_permission.id;
  else
    insert into public.clinic_role_permissions (
      clinic_id,
      role_id,
      permission_id,
      is_enabled,
      created_by,
      updated_by
    )
    values (
      p_clinic_id,
      p_role_id,
      v_permission.id,
      p_enabled,
      v_actor,
      v_actor
    )
    on conflict (clinic_id, role_id, permission_id)
    do update set
      is_enabled = excluded.is_enabled,
      updated_by = excluded.updated_by,
      updated_at = now();
  end if;

  if v_previous_effective is distinct from p_enabled then
    insert into public.audit_events (
      clinic_id,
      actor_user_id,
      event_type,
      entity_type,
      entity_id,
      payload
    )
    values (
      p_clinic_id,
      v_actor,
      'permissions.role_permission_changed',
      'permissions',
      v_permission.id,
      jsonb_build_object(
        'role_id', p_role_id,
        'role_code', v_role.code,
        'permission_code', v_permission.code,
        'enabled', p_enabled,
        'base_enabled', v_base_enabled
      )
    );
  end if;
end;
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

create trigger trg_appointment_clinical_notes_audit
after insert or update on public.appointment_clinical_notes
for each row
execute function public.audit_appointment_clinical_notes_changes();

create trigger trg_vaccinations_audit
after insert or update on public.vaccinations
for each row
execute function public.audit_vaccinations_changes();

create trigger trg_exam_orders_audit
after insert or update on public.exam_orders
for each row
execute function public.audit_exam_orders_changes();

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

create trigger trg_clinic_role_permissions_updated_at
before update on public.clinic_role_permissions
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

create trigger trg_customer_packages_updated_at
before update on public.customer_packages
for each row
execute function public.set_updated_at();

create trigger trg_exam_orders_updated_at
before update on public.exam_orders
for each row
execute function public.set_updated_at();

create trigger trg_appointments_updated_at
before update on public.appointments
for each row
execute function public.set_updated_at();

create trigger trg_appointments_validate_grooming_catalog_items
before insert or update of appointment_type, grooming_bath_catalog_item_id, grooming_trim_catalog_item_id on public.appointments
for each row
execute function public.validate_grooming_appointment_catalog_items();

create trigger trg_appointment_clinical_notes_updated_at
before update on public.appointment_clinical_notes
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

-- Quotes module completion (clinic profile, vaccine item support, share logs)
alter table public.clinics
  add column if not exists theme_id text not null default 'oceano',
  add column if not exists website text,
  add column if not exists whatsapp_phone text,
  add column if not exists notification_sender_mode text not null default 'clinic',
  add column if not exists notification_sender_name text,
  add column if not exists notification_sender_email text,
  add column if not exists notification_reply_to_email text,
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

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'clinics_theme_id_chk'
      and conrelid = 'public.clinics'::regclass
  ) then
    alter table public.clinics
      add constraint clinics_theme_id_chk
      check (theme_id in ('oceano', 'esmeralda', 'terracota', 'grafite', 'lagoa')) not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'clinics_notification_sender_mode_chk'
      and conrelid = 'public.clinics'::regclass
  ) then
    alter table public.clinics
      add constraint clinics_notification_sender_mode_chk
      check (notification_sender_mode in ('clinic', 'custom')) not valid;
  end if;
end $$;

alter table public.quotes
  add column if not exists title text,
  add column if not exists expires_at date,
  add column if not exists sent_at timestamptz,
  add column if not exists approved_at timestamptz,
  add column if not exists rejected_at timestamptz,
  add column if not exists rejection_reason text,
  add column if not exists context_snapshot jsonb not null default '{}'::jsonb;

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

create or replace function public.build_quote_snapshot_address(
  p_street text,
  p_number text,
  p_complement text,
  p_district text,
  p_city text,
  p_state text,
  p_zip text
)
returns text
language sql
immutable
as $$
  select coalesce(
    nullif(
      concat_ws(
        ', ',
        nullif(btrim(p_street), ''),
        nullif(btrim(p_number), ''),
        nullif(btrim(p_complement), ''),
        nullif(btrim(p_district), ''),
        nullif(btrim(p_city), ''),
        nullif(btrim(p_state), ''),
        nullif(btrim(p_zip), '')
      ),
      ''
    ),
    '-'
  );
$$;

create or replace function public.build_quote_context_snapshot(
  p_clinic_id uuid,
  p_customer_id uuid,
  p_pet_id uuid
)
returns jsonb
language plpgsql
as $$
declare
  v_clinic public.clinics%rowtype;
  v_customer public.customers%rowtype;
  v_pet public.pets%rowtype;
begin
  select *
  into v_clinic
  from public.clinics
  where id = p_clinic_id;

  if not found then
    raise exception 'Clinica nao encontrada para snapshot do orcamento';
  end if;

  select *
  into v_customer
  from public.customers
  where id = p_customer_id
    and clinic_id = p_clinic_id;

  if not found then
    raise exception 'Cliente nao encontrado para snapshot do orcamento';
  end if;

  if p_pet_id is not null then
    select *
    into v_pet
    from public.pets
    where id = p_pet_id
      and clinic_id = p_clinic_id;

    if not found then
      raise exception 'Pet nao encontrado para snapshot do orcamento';
    end if;
  end if;

  return jsonb_strip_nulls(
    jsonb_build_object(
      'clinic',
      jsonb_build_object(
        'name', v_clinic.name,
        'legalName', v_clinic.legal_name,
        'taxId', v_clinic.tax_id,
        'email', v_clinic.email,
        'phone', v_clinic.phone,
        'whatsappPhone', v_clinic.whatsapp_phone,
        'website', v_clinic.website,
        'address', public.build_quote_snapshot_address(
          v_clinic.address_street,
          v_clinic.address_number,
          v_clinic.address_complement,
          v_clinic.address_district,
          v_clinic.address_city,
          v_clinic.address_state,
          v_clinic.address_zip
        ),
        'quoteTerms', v_clinic.quote_terms,
        'quoteFooter', v_clinic.quote_footer
      ),
      'customer',
      jsonb_build_object(
        'fullName', v_customer.full_name,
        'document', v_customer.document,
        'email', v_customer.email,
        'phone', v_customer.phone
      ),
      'pet',
      case
        when p_pet_id is null then null
        else jsonb_build_object(
          'name', v_pet.name,
          'species', v_pet.species
        )
      end
    )
  );
end;
$$;

create or replace function public.capture_quote_context_snapshot()
returns trigger
language plpgsql
as $$
begin
  new.context_snapshot := public.build_quote_context_snapshot(
    new.clinic_id,
    new.customer_id,
    new.pet_id
  );
  return new;
end;
$$;

update public.quotes q
set context_snapshot = public.build_quote_context_snapshot(q.clinic_id, q.customer_id, q.pet_id)
where q.context_snapshot = '{}'::jsonb;

create or replace function public.prevent_quote_context_mutation()
returns trigger
language plpgsql
as $$
begin
  if old.customer_id is distinct from new.customer_id
     or old.pet_id is distinct from new.pet_id then
    raise exception 'Cliente e pet do orcamento ficam congelados apos a criacao do rascunho';
  end if;

  if old.context_snapshot is distinct from new.context_snapshot then
    raise exception 'Snapshot do orcamento nao pode ser alterado manualmente';
  end if;

  return new;
end;
$$;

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
  end if;
end $$;

create index if not exists quote_items_quote_vaccination_idx
  on public.quote_items (clinic_id, quote_id, vaccination_id)
  where vaccination_id is not null;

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

create or replace function public.sync_quote_total_on_discount_update()
returns trigger
language plpgsql
as $$
begin
  new.total := greatest(
    coalesce(new.subtotal, 0) - coalesce(new.discount_total, 0) - coalesce(new.loyalty_discount, 0),
    0
  );
  return new;
end;
$$;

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

drop trigger if exists trg_quotes_track_status_metadata on public.quotes;
create trigger trg_quotes_track_status_metadata
before insert or update of status, rejection_reason on public.quotes
for each row
execute function public.track_quote_status_metadata();

drop trigger if exists trg_quotes_capture_context_snapshot on public.quotes;
create trigger trg_quotes_capture_context_snapshot
before insert on public.quotes
for each row
execute function public.capture_quote_context_snapshot();

drop trigger if exists trg_quotes_lock_context_snapshot on public.quotes;
create trigger trg_quotes_lock_context_snapshot
before update of customer_id, pet_id, context_snapshot on public.quotes
for each row
execute function public.prevent_quote_context_mutation();

drop trigger if exists trg_quotes_sync_total_on_discount on public.quotes;
create trigger trg_quotes_sync_total_on_discount
before insert or update of subtotal, discount_total, loyalty_discount on public.quotes
for each row
execute function public.sync_quote_total_on_discount_update();

drop trigger if exists trg_quote_items_validate_context on public.quote_items;
create trigger trg_quote_items_validate_context
before insert or update of item_type, catalog_item_id, package_id, vaccination_id, quote_id, description on public.quote_items
for each row
execute function public.validate_quote_item_context();

create index if not exists audit_events_clinic_entity_idx
on public.audit_events (clinic_id, entity_type, entity_id, created_at desc);

create index if not exists audit_events_clinic_actor_idx
on public.audit_events (clinic_id, actor_user_id, created_at desc);

create or replace function public.mask_audit_recipient(p_value text)
returns text
language plpgsql
immutable
as $$
declare
  v_value text := btrim(coalesce(p_value, ''));
  v_at_pos integer;
begin
  if v_value = '' then
    return null;
  end if;

  if position('@' in v_value) > 1 then
    v_at_pos := position('@' in v_value);
    return left(v_value, 2) || repeat('*', greatest(v_at_pos - 3, 1)) || substring(v_value from v_at_pos);
  end if;

  v_value := regexp_replace(v_value, '\D', '', 'g');
  if length(v_value) >= 4 then
    return repeat('*', greatest(length(v_value) - 4, 1)) || right(v_value, 4);
  end if;

  return repeat('*', greatest(length(v_value), 1));
end;
$$;

create or replace function public.audit_business_events()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else '{}'::jsonb end;
  v_new jsonb := case when tg_op in ('UPDATE', 'INSERT') then to_jsonb(new) else '{}'::jsonb end;
  v_clinic_id uuid;
  v_actor uuid := auth.uid();
  v_entity_id uuid;
  v_event_type text;
  v_changed_fields text[];
  v_payload jsonb := '{}'::jsonb;
begin
  if v_row is null then
    return coalesce(new, old);
  end if;

  v_clinic_id := nullif(v_row->>'clinic_id', '')::uuid;
  if v_clinic_id is null then
    return coalesce(new, old);
  end if;

  v_entity_id := nullif(v_row->>'id', '')::uuid;

  if v_actor is null and (v_row->>'updated_by') ~* '^[0-9a-f-]{36}$' then
    v_actor := (v_row->>'updated_by')::uuid;
  end if;
  if v_actor is null and (v_row->>'created_by') ~* '^[0-9a-f-]{36}$' then
    v_actor := (v_row->>'created_by')::uuid;
  end if;
  if v_actor is null and (v_row->>'sent_by') ~* '^[0-9a-f-]{36}$' then
    v_actor := (v_row->>'sent_by')::uuid;
  end if;
  if v_actor is null and (v_row->>'invited_by') ~* '^[0-9a-f-]{36}$' then
    v_actor := (v_row->>'invited_by')::uuid;
  end if;

  if tg_op = 'UPDATE' then
    select coalesce(array_agg(diff.key order by diff.key), '{}'::text[])
    into v_changed_fields
    from (
      select n.key
      from jsonb_each(v_new) as n
      where n.key not in ('updated_at')
        and coalesce(v_old->n.key, 'null'::jsonb) is distinct from n.value
    ) as diff;
  else
    v_changed_fields := '{}'::text[];
  end if;

  if tg_table_name = 'quotes' then
    if tg_op = 'INSERT' then
      v_event_type := 'quote.created';
    elsif tg_op = 'DELETE' then
      v_event_type := 'quote.deleted';
    elsif old.status is distinct from new.status then
      v_event_type := 'quote.status_changed';
    else
      v_event_type := 'quote.updated';
    end if;

    v_payload := jsonb_strip_nulls(
      jsonb_build_object(
        'quote_number', coalesce(v_new->>'quote_number', v_old->>'quote_number'),
        'status_from', case when tg_op = 'UPDATE' then old.status::text else null end,
        'status_to', case when tg_op = 'UPDATE' then new.status::text else null end,
        'total', coalesce(v_new->'total', v_old->'total'),
        'customer_id', coalesce(v_new->>'customer_id', v_old->>'customer_id'),
        'pet_id', coalesce(v_new->>'pet_id', v_old->>'pet_id'),
        'changed_fields', to_jsonb(v_changed_fields)
      )
    );
  elsif tg_table_name = 'quote_items' then
    if tg_op = 'INSERT' then
      v_event_type := 'quote_item.created';
    elsif tg_op = 'DELETE' then
      v_event_type := 'quote_item.deleted';
    else
      v_event_type := 'quote_item.updated';
    end if;

    v_payload := jsonb_strip_nulls(
      jsonb_build_object(
        'quote_id', coalesce(v_new->>'quote_id', v_old->>'quote_id'),
        'item_type', coalesce(v_new->>'item_type', v_old->>'item_type'),
        'quantity', coalesce(v_new->'quantity', v_old->'quantity'),
        'unit_price', coalesce(v_new->'unit_price', v_old->'unit_price'),
        'item_discount', coalesce(v_new->'item_discount', v_old->'item_discount'),
        'line_total', coalesce(v_new->'line_total', v_old->'line_total'),
        'changed_fields', to_jsonb(v_changed_fields)
      )
    );
  elsif tg_table_name = 'quote_shares' then
    if tg_op = 'INSERT' then
      v_event_type := 'quote_share.created';
    elsif tg_op = 'DELETE' then
      v_event_type := 'quote_share.deleted';
    else
      v_event_type := 'quote_share.updated';
    end if;

    v_payload := jsonb_strip_nulls(
      jsonb_build_object(
        'quote_id', coalesce(v_new->>'quote_id', v_old->>'quote_id'),
        'channel', coalesce(v_new->>'channel', v_old->>'channel'),
        'delivery_status', coalesce(v_new->>'delivery_status', v_old->>'delivery_status'),
        'recipient_masked', public.mask_audit_recipient(coalesce(v_new->>'recipient', v_old->>'recipient')),
        'changed_fields', to_jsonb(v_changed_fields)
      )
    );
  elsif tg_table_name = 'clinic_memberships' then
    if tg_op = 'INSERT' then
      v_event_type := 'membership.created';
    elsif tg_op = 'DELETE' then
      v_event_type := 'membership.deleted';
    elsif old.status is distinct from new.status then
      v_event_type := 'membership.status_changed';
    elsif old.role_id is distinct from new.role_id then
      v_event_type := 'membership.role_changed';
    else
      v_event_type := 'membership.updated';
    end if;

    v_payload := jsonb_strip_nulls(
      jsonb_build_object(
        'target_user_id', coalesce(v_new->>'user_id', v_old->>'user_id'),
        'status_from', case when tg_op = 'UPDATE' then old.status::text else null end,
        'status_to', case when tg_op = 'UPDATE' then new.status::text else null end,
        'role_from', case when tg_op = 'UPDATE' then old.role_id::text else null end,
        'role_to', case when tg_op = 'UPDATE' then new.role_id::text else null end,
        'changed_fields', to_jsonb(v_changed_fields)
      )
    );
  elsif tg_table_name = 'catalog_items' then
    if tg_op = 'INSERT' then
      v_event_type := 'catalog_item.created';
    elsif tg_op = 'DELETE' then
      v_event_type := 'catalog_item.deleted';
    elsif old.is_active is distinct from new.is_active then
      v_event_type := 'catalog_item.status_changed';
    else
      v_event_type := 'catalog_item.updated';
    end if;

    v_payload := jsonb_strip_nulls(
      jsonb_build_object(
        'name', coalesce(v_new->>'name', v_old->>'name'),
        'kind', coalesce(v_new->>'kind', v_old->>'kind'),
        'is_active', coalesce(v_new->'is_active', v_old->'is_active'),
        'sale_price', coalesce(v_new->'sale_price', v_old->'sale_price'),
        'current_stock', coalesce(v_new->'current_stock', v_old->'current_stock'),
        'changed_fields', to_jsonb(v_changed_fields)
      )
    );
  else
    return coalesce(new, old);
  end if;

  insert into public.audit_events (
    clinic_id,
    actor_user_id,
    event_type,
    entity_type,
    entity_id,
    payload
  )
  values (
    v_clinic_id,
    v_actor,
    v_event_type,
    tg_table_name,
    v_entity_id,
    v_payload
  );

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_quotes_audit_business on public.quotes;
create trigger trg_quotes_audit_business
after insert or update or delete on public.quotes
for each row
execute function public.audit_business_events();

drop trigger if exists trg_quote_items_audit_business on public.quote_items;
create trigger trg_quote_items_audit_business
after insert or update or delete on public.quote_items
for each row
execute function public.audit_business_events();

drop trigger if exists trg_quote_shares_audit_business on public.quote_shares;
create trigger trg_quote_shares_audit_business
after insert or update or delete on public.quote_shares
for each row
execute function public.audit_business_events();

drop trigger if exists trg_memberships_audit_business on public.clinic_memberships;
create trigger trg_memberships_audit_business
after insert or update or delete on public.clinic_memberships
for each row
execute function public.audit_business_events();

drop trigger if exists trg_catalog_items_audit_business on public.catalog_items;
create trigger trg_catalog_items_audit_business
after insert or update or delete on public.catalog_items
for each row
execute function public.audit_business_events();

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke insert, update, delete on public.audit_events from authenticated';
  end if;

  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke insert, update, delete on public.audit_events from anon';
  end if;
end $$;

select public.seed_default_roles_permissions();

drop function public.seed_default_roles_permissions();

commit;

create table if not exists public.notification_templates (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  trigger_key text not null,
  channel text not null check (channel in ('email', 'whatsapp')),
  subject text,
  body text not null,
  is_active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, trigger_key, channel)
);

create index if not exists notification_templates_clinic_idx
  on public.notification_templates (clinic_id, channel, is_active);

create table if not exists public.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  template_id uuid references public.notification_templates(id) on delete set null,
  channel text not null check (channel in ('email', 'whatsapp')),
  recipient text not null,
  subject text,
  body text not null,
  entity_type text,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'processing', 'sent', 'failed')),
  scheduled_for timestamptz not null default now(),
  sent_at timestamptz,
  last_error text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notification_jobs_clinic_status_idx
  on public.notification_jobs (clinic_id, status, scheduled_for);

create table if not exists public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  job_id uuid not null references public.notification_jobs(id) on delete cascade,
  provider text not null,
  external_id text,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  response_payload jsonb not null default '{}'::jsonb,
  attempted_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists notification_deliveries_job_idx
  on public.notification_deliveries (clinic_id, job_id, attempted_at desc);

create or replace function public.get_clinic_invitation_context(p_token uuid)
returns table (
  clinic_id uuid,
  clinic_name text,
  email text,
  role_name text,
  role_code text,
  status public.invitation_status,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  select
    invitation.clinic_id,
    clinic.name,
    invitation.email,
    role.name,
    role.code,
    invitation.status,
    invitation.expires_at
  from public.clinic_invitations invitation
  join public.clinics clinic on clinic.id = invitation.clinic_id
  join public.roles role on role.id = invitation.role_id
  where invitation.token = p_token;
end;
$$;

create or replace function public.accept_clinic_invitation(p_token uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invitation public.clinic_invitations%rowtype;
  v_membership_id uuid;
  v_user_email text;
begin
  if auth.uid() is null then
    raise exception 'Autenticação obrigatória para aceitar convites';
  end if;

  select email
  into v_user_email
  from auth.users
  where id = auth.uid();

  if v_user_email is null then
    raise exception 'Usuário autenticado sem e-mail';
  end if;

  select *
  into v_invitation
  from public.clinic_invitations
  where token = p_token
  for update;

  if not found then
    raise exception 'Convite não encontrado';
  end if;

  if v_invitation.status <> 'pending' then
    raise exception 'Convite não está disponível';
  end if;

  if v_invitation.expires_at <= now() then
    update public.clinic_invitations
      set status = 'expired', updated_at = now()
      where id = v_invitation.id;
    raise exception 'Convite expirado';
  end if;

  if lower(v_invitation.email) <> lower(v_user_email) then
    raise exception 'Convite pertence a outro e-mail';
  end if;

  insert into public.clinic_memberships (
    clinic_id,
    user_id,
    role_id,
    status,
    invited_email,
    invited_by,
    activated_at,
    revoked_at,
    created_by
  )
  values (
    v_invitation.clinic_id,
    auth.uid(),
    v_invitation.role_id,
    'active',
    v_user_email,
    v_invitation.created_by,
    now(),
    null,
    coalesce(v_invitation.created_by, auth.uid())
  )
  on conflict (clinic_id, user_id) do update
    set role_id = excluded.role_id,
        status = 'active',
        invited_email = excluded.invited_email,
        invited_by = excluded.invited_by,
        activated_at = now(),
        revoked_at = null,
        updated_at = now()
  returning id into v_membership_id;

  update public.clinic_invitations
  set status = 'accepted',
      accepted_by = auth.uid(),
      accepted_at = now(),
      updated_at = now()
  where id = v_invitation.id;

  return v_membership_id;
end;
$$;

grant execute on function public.get_clinic_invitation_context(uuid) to anon, authenticated;
grant execute on function public.accept_clinic_invitation(uuid) to authenticated;

create or replace function public.sync_my_membership_email(p_email text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_email text := nullif(btrim(p_email), '');
  v_updated integer := 0;
begin
  if v_actor is null then
    raise exception 'Autenticação obrigatória para atualizar o e-mail do perfil';
  end if;

  if v_email is null then
    raise exception 'E-mail obrigatório para sincronizar o perfil';
  end if;

  update public.clinic_memberships
  set
    invited_email = v_email,
    updated_at = now()
  where user_id = v_actor
    and invited_email is distinct from v_email;

  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

grant execute on function public.sync_my_membership_email(text) to authenticated;

create or replace function public.list_clinic_professionals(p_clinic_id uuid)
returns table (
  user_id uuid,
  full_name text,
  email text,
  role_code text,
  role_name text
)
language sql
security definer
set search_path = public, auth
as $$
  select
    membership.user_id,
    coalesce(
      nullif(btrim("user".raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim("user".raw_user_meta_data ->> 'name'), ''),
      nullif(btrim("user".raw_user_meta_data ->> 'display_name'), ''),
      nullif(
        btrim(
          initcap(
            replace(
              replace(
                replace(split_part(coalesce(membership.invited_email, "user".email, ''), '@', 1), '.', ' '),
                '_',
                ' '
              ),
              '-',
              ' '
            )
          )
        ),
        ''
      )
    ) as full_name,
    coalesce(nullif(btrim(membership.invited_email), ''), "user".email) as email,
    role.code as role_code,
    role.name as role_name
  from public.clinic_memberships membership
  join auth.users "user"
    on "user".id = membership.user_id
  left join public.roles role
    on role.id = membership.role_id
  where membership.clinic_id = p_clinic_id
    and membership.status = 'active'
    and public.is_active_member(p_clinic_id)
  order by
    coalesce(
      nullif(btrim("user".raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim("user".raw_user_meta_data ->> 'name'), ''),
      nullif(btrim("user".raw_user_meta_data ->> 'display_name'), ''),
      nullif(
        btrim(
          initcap(
            replace(
              replace(
                replace(split_part(coalesce(membership.invited_email, "user".email, ''), '@', 1), '.', ' '),
                '_',
                ' '
              ),
              '-',
              ' '
            )
          )
        ),
        ''
      ),
      "user".email,
      membership.user_id::text
    ) asc;
$$;

grant execute on function public.list_clinic_professionals(uuid) to authenticated;

create or replace function public.list_clinic_user_directory(p_clinic_id uuid)
returns table (
  user_id uuid,
  full_name text,
  email text,
  membership_status text
)
language sql
security definer
set search_path = public, auth
as $$
  with ranked_memberships as (
    select distinct on (membership.user_id)
      membership.user_id,
      membership.status,
      membership.invited_email,
      membership.created_at,
      membership.activated_at,
      membership.revoked_at
    from public.clinic_memberships membership
    where membership.clinic_id = p_clinic_id
      and public.is_active_member(p_clinic_id)
    order by
      membership.user_id,
      case membership.status
        when 'active' then 0
        when 'invited' then 1
        else 2
      end,
      coalesce(membership.activated_at, membership.created_at, membership.revoked_at) desc nulls last,
      membership.created_at desc
  )
  select
    membership.user_id,
    coalesce(
      nullif(btrim("user".raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim("user".raw_user_meta_data ->> 'name'), ''),
      nullif(btrim("user".raw_user_meta_data ->> 'display_name'), ''),
      nullif(
        btrim(
          initcap(
            replace(
              replace(
                replace(split_part(coalesce(membership.invited_email, "user".email, ''), '@', 1), '.', ' '),
                '_',
                ' '
              ),
              '-',
              ' '
            )
          )
        ),
        ''
      )
    ) as full_name,
    coalesce(nullif(btrim(membership.invited_email), ''), "user".email) as email,
    membership.status::text as membership_status
  from ranked_memberships membership
  join auth.users "user"
    on "user".id = membership.user_id
  order by
    coalesce(
      nullif(btrim("user".raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim("user".raw_user_meta_data ->> 'name'), ''),
      nullif(btrim("user".raw_user_meta_data ->> 'display_name'), ''),
      nullif(
        btrim(
          initcap(
            replace(
              replace(
                replace(split_part(coalesce(membership.invited_email, "user".email, ''), '@', 1), '.', ' '),
                '_',
                ' '
              ),
              '-',
              ' '
            )
          )
        ),
        ''
      ),
      "user".email,
      membership.user_id::text
    ) asc;
$$;

grant execute on function public.list_clinic_user_directory(uuid) to authenticated;

create or replace function public.enqueue_pending_membership_from_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clinic_id uuid;
  v_requested_role_code text;
  v_role_id uuid;
begin
  if coalesce(new.raw_user_meta_data ->> 'legacy_signup', 'false') <> 'true' then
    return new;
  end if;

  select id
  into v_clinic_id
  from public.clinics
  where is_active = true
  order by created_at asc
  limit 1;

  if v_clinic_id is null then
    return new;
  end if;

  v_requested_role_code := upper(
    coalesce(new.raw_user_meta_data ->> 'requested_role', 'RECEPCAO')
  );

  if v_requested_role_code in ('FUNCIONARIO', 'ESTAGIARIO') then
    v_requested_role_code := 'RECEPCAO';
  end if;

  if v_requested_role_code not in ('RECEPCAO', 'VETERINARIO', 'BANHO_TOSA', 'FINANCEIRO', 'ADMIN') then
    v_requested_role_code := 'RECEPCAO';
  end if;

  select id
  into v_role_id
  from public.roles
  where code = v_requested_role_code
  limit 1;

  if v_role_id is null then
    select id
    into v_role_id
    from public.roles
    where code = 'RECEPCAO'
    limit 1;
  end if;

  if v_role_id is null then
    raise exception 'Role RECEPCAO não configurada';
  end if;

  insert into public.clinic_memberships (
    clinic_id,
    user_id,
    role_id,
    status,
    invited_email,
    invited_by,
    activated_at,
    revoked_at,
    created_by
  )
  values (
    v_clinic_id,
    new.id,
    v_role_id,
    'invited',
    new.email,
    null,
    null,
    null,
    new.id
  )
  on conflict (clinic_id, user_id) do update
  set
    role_id = excluded.role_id,
    status = 'invited',
    invited_email = excluded.invited_email,
    invited_by = null,
    activated_at = null,
    revoked_at = null,
    updated_at = now();

  return new;
end;
$$;
