begin;

do $$
begin
  create type public.exam_status as enum (
    'requested',
    'collected',
    'processing',
    'completed',
    'cancelled'
  );
exception
  when duplicate_object then null;
end $$;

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

create index if not exists vaccinations_clinic_pet_status_idx
  on public.vaccinations (clinic_id, pet_id, status, next_due_date);

insert into public.permissions (code, name, description)
values
  ('exams.read', 'Visualizar exames', 'Visualizar solicitações e status de exames'),
  ('exams.write', 'Editar exames', 'Criar e atualizar solicitações de exames')
on conflict (code) do update
set
  name = excluded.name,
  description = excluded.description,
  updated_at = now();

insert into public.role_permissions (role_id, permission_id)
select
  r.id,
  p.id
from (
  values
    ('ADMIN', 'exams.read'),
    ('ADMIN', 'exams.write'),
    ('FUNCIONARIO', 'exams.read'),
    ('FUNCIONARIO', 'exams.write'),
    ('ESTAGIARIO', 'exams.read'),
    ('RECEPCAO', 'exams.read'),
    ('RECEPCAO', 'exams.write'),
    ('VETERINARIO', 'exams.read'),
    ('VETERINARIO', 'exams.write')
) as mapping(role_code, permission_code)
join public.roles r
  on r.code = mapping.role_code
join public.permissions p
  on p.code = mapping.permission_code
on conflict do nothing;

alter table public.exam_orders enable row level security;

drop policy if exists exam_orders_select on public.exam_orders;
drop policy if exists exam_orders_insert on public.exam_orders;
drop policy if exists exam_orders_update on public.exam_orders;
drop policy if exists exam_orders_delete on public.exam_orders;

create policy exam_orders_select
on public.exam_orders
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'exams.read')
    or public.has_permission(clinic_id, 'exams.write')
  )
);

create policy exam_orders_insert
on public.exam_orders
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'exams.write')
);

create policy exam_orders_update
on public.exam_orders
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'exams.write')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'exams.write')
);

create policy exam_orders_delete
on public.exam_orders
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'exams.write')
);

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

drop trigger if exists trg_exam_orders_updated_at on public.exam_orders;
create trigger trg_exam_orders_updated_at
before update on public.exam_orders
for each row
execute function public.set_updated_at();

drop trigger if exists trg_vaccinations_audit on public.vaccinations;
create trigger trg_vaccinations_audit
after insert or update on public.vaccinations
for each row
execute function public.audit_vaccinations_changes();

drop trigger if exists trg_exam_orders_audit on public.exam_orders;
create trigger trg_exam_orders_audit
after insert or update on public.exam_orders
for each row
execute function public.audit_exam_orders_changes();

commit;
