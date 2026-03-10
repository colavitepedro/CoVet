begin;

do $$
begin
  create type public.customer_package_status as enum (
    'active',
    'paused',
    'completed',
    'cancelled'
  );
exception
  when duplicate_object then null;
end $$;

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

alter table public.customer_packages enable row level security;

drop policy if exists customer_packages_select on public.customer_packages;
drop policy if exists customer_packages_insert on public.customer_packages;
drop policy if exists customer_packages_update on public.customer_packages;
drop policy if exists customer_packages_delete on public.customer_packages;

create policy customer_packages_select
on public.customer_packages
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'customers.read')
    or public.has_permission(clinic_id, 'customers.write')
    or public.has_permission(clinic_id, 'packages.manage')
  )
);

create policy customer_packages_insert
on public.customer_packages
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);

create policy customer_packages_update
on public.customer_packages
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);

create policy customer_packages_delete
on public.customer_packages
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);

drop trigger if exists trg_customer_packages_updated_at on public.customer_packages;
create trigger trg_customer_packages_updated_at
before update on public.customer_packages
for each row
execute function public.set_updated_at();

commit;
