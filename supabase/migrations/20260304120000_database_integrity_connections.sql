begin;

create unique index if not exists pets_id_customer_clinic_uidx
  on public.pets (id, customer_id, clinic_id);

create index if not exists exam_orders_clinic_appointment_idx
  on public.exam_orders (clinic_id, appointment_id)
  where appointment_id is not null;

create index if not exists quotes_clinic_customer_pet_idx
  on public.quotes (clinic_id, customer_id, pet_id)
  where pet_id is not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'appointments_pet_customer_clinic_fk'
      and conrelid = 'public.appointments'::regclass
  ) then
    alter table public.appointments
      add constraint appointments_pet_customer_clinic_fk
      foreign key (pet_id, customer_id, clinic_id)
      references public.pets (id, customer_id, clinic_id)
      on delete restrict
      not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'exam_orders_pet_customer_clinic_fk'
      and conrelid = 'public.exam_orders'::regclass
  ) then
    alter table public.exam_orders
      add constraint exam_orders_pet_customer_clinic_fk
      foreign key (pet_id, customer_id, clinic_id)
      references public.pets (id, customer_id, clinic_id)
      on delete restrict
      not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'vaccinations_pet_customer_clinic_fk'
      and conrelid = 'public.vaccinations'::regclass
  ) then
    alter table public.vaccinations
      add constraint vaccinations_pet_customer_clinic_fk
      foreign key (pet_id, customer_id, clinic_id)
      references public.pets (id, customer_id, clinic_id)
      on delete restrict
      not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'quotes_pet_customer_clinic_fk'
      and conrelid = 'public.quotes'::regclass
  ) then
    alter table public.quotes
      add constraint quotes_pet_customer_clinic_fk
      foreign key (pet_id, customer_id, clinic_id)
      references public.pets (id, customer_id, clinic_id)
      on delete restrict
      not valid;
  end if;
end $$;

create or replace function public.validate_appointment_reference_consistency()
returns trigger
language plpgsql
as $$
begin
  if new.appointment_id is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.appointments a
    where a.id = new.appointment_id
      and a.clinic_id = new.clinic_id
      and a.customer_id = new.customer_id
      and a.pet_id = new.pet_id
  ) then
    raise exception
      using
        errcode = '23514',
        message = 'appointment_id precisa estar vinculado ao mesmo clinic_id, customer_id e pet_id';
  end if;

  return new;
end;
$$;

create or replace function public.validate_appointment_professional_membership()
returns trigger
language plpgsql
as $$
begin
  if new.professional_id is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.clinic_memberships cm
    where cm.clinic_id = new.clinic_id
      and cm.user_id = new.professional_id
      and cm.status = 'active'
  ) then
    raise exception
      using
        errcode = '23514',
        message = 'professional_id precisa ter membership ativo na clinica';
  end if;

  return new;
end;
$$;

create or replace function public.prevent_appointment_subject_change_when_linked()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE'
     and (
       old.clinic_id is distinct from new.clinic_id
       or old.customer_id is distinct from new.customer_id
       or old.pet_id is distinct from new.pet_id
     )
     and (
       exists (
         select 1
         from public.vaccinations v
         where v.appointment_id = old.id
       )
       or exists (
         select 1
         from public.exam_orders eo
         where eo.appointment_id = old.id
       )
     ) then
    raise exception
      using
        errcode = '23503',
        message = 'nao e permitido alterar clinic_id/customer_id/pet_id de agendamento vinculado a vacina ou exame';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_exam_orders_validate_appointment_reference on public.exam_orders;
create trigger trg_exam_orders_validate_appointment_reference
before insert or update of clinic_id, customer_id, pet_id, appointment_id on public.exam_orders
for each row
execute function public.validate_appointment_reference_consistency();

drop trigger if exists trg_vaccinations_validate_appointment_reference on public.vaccinations;
create trigger trg_vaccinations_validate_appointment_reference
before insert or update of clinic_id, customer_id, pet_id, appointment_id on public.vaccinations
for each row
execute function public.validate_appointment_reference_consistency();

drop trigger if exists trg_appointments_validate_professional_membership on public.appointments;
create trigger trg_appointments_validate_professional_membership
before insert or update of clinic_id, professional_id on public.appointments
for each row
execute function public.validate_appointment_professional_membership();

drop trigger if exists trg_appointments_protect_subject_linked on public.appointments;
create trigger trg_appointments_protect_subject_linked
before update of clinic_id, customer_id, pet_id on public.appointments
for each row
execute function public.prevent_appointment_subject_change_when_linked();

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'vaccinations_status_dates_consistency_chk'
      and conrelid = 'public.vaccinations'::regclass
  ) then
    alter table public.vaccinations
      add constraint vaccinations_status_dates_consistency_chk
      check (
        (status <> 'completed' or application_date is not null)
        and (next_due_date is null or application_date is null or next_due_date >= application_date)
      ) not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'exam_orders_status_dates_consistency_chk'
      and conrelid = 'public.exam_orders'::regclass
  ) then
    alter table public.exam_orders
      add constraint exam_orders_status_dates_consistency_chk
      check (
        (status not in ('collected', 'processing', 'completed') or collection_date is not null)
        and (status <> 'completed' or result_date is not null)
        and (result_date is null or collection_date is null or result_date >= collection_date)
      ) not valid;
  end if;
end $$;

create or replace function public.database_integrity_report(p_clinic_id uuid default null)
returns table (
  check_name text,
  broken_rows bigint
)
language sql
stable
set search_path = public
as $$
  select
    'appointments_pet_customer_mismatch'::text as check_name,
    count(*)::bigint as broken_rows
  from public.appointments a
  where (p_clinic_id is null or a.clinic_id = p_clinic_id)
    and not exists (
      select 1
      from public.pets p
      where p.id = a.pet_id
        and p.customer_id = a.customer_id
        and p.clinic_id = a.clinic_id
    )

  union all

  select
    'quotes_pet_customer_mismatch'::text,
    count(*)::bigint
  from public.quotes q
  where (p_clinic_id is null or q.clinic_id = p_clinic_id)
    and q.pet_id is not null
    and not exists (
      select 1
      from public.pets p
      where p.id = q.pet_id
        and p.customer_id = q.customer_id
        and p.clinic_id = q.clinic_id
    )

  union all

  select
    'vaccinations_pet_customer_mismatch'::text,
    count(*)::bigint
  from public.vaccinations v
  where (p_clinic_id is null or v.clinic_id = p_clinic_id)
    and not exists (
      select 1
      from public.pets p
      where p.id = v.pet_id
        and p.customer_id = v.customer_id
        and p.clinic_id = v.clinic_id
    )

  union all

  select
    'exam_orders_pet_customer_mismatch'::text,
    count(*)::bigint
  from public.exam_orders eo
  where (p_clinic_id is null or eo.clinic_id = p_clinic_id)
    and not exists (
      select 1
      from public.pets p
      where p.id = eo.pet_id
        and p.customer_id = eo.customer_id
        and p.clinic_id = eo.clinic_id
    )

  union all

  select
    'vaccinations_appointment_context_mismatch'::text,
    count(*)::bigint
  from public.vaccinations v
  where (p_clinic_id is null or v.clinic_id = p_clinic_id)
    and v.appointment_id is not null
    and not exists (
      select 1
      from public.appointments a
      where a.id = v.appointment_id
        and a.clinic_id = v.clinic_id
        and a.customer_id = v.customer_id
        and a.pet_id = v.pet_id
    )

  union all

  select
    'exam_orders_appointment_context_mismatch'::text,
    count(*)::bigint
  from public.exam_orders eo
  where (p_clinic_id is null or eo.clinic_id = p_clinic_id)
    and eo.appointment_id is not null
    and not exists (
      select 1
      from public.appointments a
      where a.id = eo.appointment_id
        and a.clinic_id = eo.clinic_id
        and a.customer_id = eo.customer_id
        and a.pet_id = eo.pet_id
    )

  union all

  select
    'appointments_professional_without_active_membership'::text,
    count(*)::bigint
  from public.appointments a
  where (p_clinic_id is null or a.clinic_id = p_clinic_id)
    and a.professional_id is not null
    and not exists (
      select 1
      from public.clinic_memberships cm
      where cm.clinic_id = a.clinic_id
        and cm.user_id = a.professional_id
        and cm.status = 'active'
    );
$$;

comment on function public.database_integrity_report(uuid)
is 'Retorna contagem de inconsistencias de relacionamento por clinica. Execute antes de validar constraints NOT VALID.';

commit;
