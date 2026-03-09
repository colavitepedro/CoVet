begin;

alter table public.customer_packages
  add column if not exists pet_id uuid;

do $$
begin
  alter table public.customer_packages
    add constraint customer_packages_pet_clinic_fk
    foreign key (pet_id, clinic_id)
    references public.pets(id, clinic_id)
    on delete restrict;
exception
  when duplicate_object then null;
end $$;

drop index if exists public.customer_packages_customer_package_open_idx;
create unique index if not exists customer_packages_customer_package_open_idx
on public.customer_packages (
  clinic_id,
  customer_id,
  package_id,
  coalesce(pet_id, '00000000-0000-0000-0000-000000000000'::uuid)
)
where status in ('active', 'paused');

create index if not exists customer_packages_pet_status_idx
on public.customer_packages (clinic_id, pet_id, status, assigned_at desc);

alter table public.appointments
  add column if not exists billing_mode text not null default 'none',
  add column if not exists service_catalog_item_id uuid,
  add column if not exists service_label text,
  add column if not exists service_unit_price numeric(12,2),
  add column if not exists customer_package_id uuid,
  add column if not exists package_item_id uuid,
  add column if not exists package_item_label text,
  add column if not exists package_usage_quantity numeric(12,3) not null default 1,
  add column if not exists financial_quote_id uuid,
  add column if not exists follow_up_of_appointment_id uuid;

do $$
begin
  alter table public.appointments
    add constraint appointments_service_unit_price_chk
    check (service_unit_price is null or service_unit_price >= 0);
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.appointments
    add constraint appointments_package_usage_quantity_chk
    check (package_usage_quantity > 0);
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.appointments
    add constraint appointments_service_catalog_item_fk
    foreign key (service_catalog_item_id, clinic_id)
    references public.catalog_items(id, clinic_id)
    on delete restrict;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.appointments
    add constraint appointments_customer_package_fk
    foreign key (customer_package_id, clinic_id)
    references public.customer_packages(id, clinic_id)
    on delete restrict;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.appointments
    add constraint appointments_package_item_fk
    foreign key (package_item_id)
    references public.package_items(id)
    on delete restrict;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.appointments
    add constraint appointments_follow_up_fk
    foreign key (follow_up_of_appointment_id, clinic_id)
    references public.appointments(id, clinic_id)
    on delete set null;
exception
  when duplicate_object then null;
end $$;

create index if not exists appointments_clinic_billing_mode_idx
on public.appointments (clinic_id, billing_mode, scheduled_start desc);

create index if not exists appointments_customer_package_idx
on public.appointments (clinic_id, customer_package_id)
where customer_package_id is not null;

alter table public.quotes
  add column if not exists origin_appointment_id uuid,
  add column if not exists auto_generated_from_appointment boolean not null default false;

do $$
begin
  alter table public.quotes
    add constraint quotes_origin_appointment_fk
    foreign key (origin_appointment_id, clinic_id)
    references public.appointments(id, clinic_id)
    on delete set null;
exception
  when duplicate_object then null;
end $$;

create unique index if not exists quotes_origin_appointment_idx
on public.quotes (clinic_id, origin_appointment_id)
where origin_appointment_id is not null;

do $$
begin
  alter table public.appointments
    add constraint appointments_financial_quote_fk
    foreign key (financial_quote_id, clinic_id)
    references public.quotes(id, clinic_id)
    on delete set null;
exception
  when duplicate_object then null;
end $$;

create unique index if not exists appointments_financial_quote_idx
on public.appointments (clinic_id, financial_quote_id)
where financial_quote_id is not null;

create table if not exists public.customer_package_usages (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  customer_package_id uuid not null,
  appointment_id uuid not null,
  package_item_id uuid not null,
  pet_id uuid,
  quantity_used numeric(12,3) not null default 1 check (quantity_used > 0),
  notes text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (appointment_id, package_item_id),
  constraint customer_package_usages_customer_package_fk
    foreign key (customer_package_id, clinic_id)
    references public.customer_packages(id, clinic_id)
    on delete cascade,
  constraint customer_package_usages_appointment_fk
    foreign key (appointment_id, clinic_id)
    references public.appointments(id, clinic_id)
    on delete cascade,
  constraint customer_package_usages_package_item_fk
    foreign key (package_item_id)
    references public.package_items(id)
    on delete restrict,
  constraint customer_package_usages_pet_fk
    foreign key (pet_id, clinic_id)
    references public.pets(id, clinic_id)
    on delete set null
);

create index if not exists customer_package_usages_customer_package_idx
on public.customer_package_usages (clinic_id, customer_package_id, created_at desc);

create index if not exists customer_package_usages_appointment_idx
on public.customer_package_usages (clinic_id, appointment_id);

create or replace function public.validate_customer_package_pet()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_pet_customer_id uuid;
begin
  if new.pet_id is null then
    return new;
  end if;

  select customer_id
  into v_pet_customer_id
  from public.pets
  where id = new.pet_id
    and clinic_id = new.clinic_id;

  if v_pet_customer_id is null then
    raise exception 'Pet do pacote nao encontrado';
  end if;

  if v_pet_customer_id <> new.customer_id then
    raise exception 'O pet selecionado nao pertence a este cliente';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_customer_packages_validate_pet on public.customer_packages;
create trigger trg_customer_packages_validate_pet
before insert or update of customer_id, pet_id on public.customer_packages
for each row
execute function public.validate_customer_package_pet();

create or replace function public.validate_appointment_billing_links()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_service_kind public.catalog_item_kind;
  v_package_customer_id uuid;
  v_package_pet_id uuid;
  v_package_status public.customer_package_status;
  v_package_id uuid;
  v_item_kind public.catalog_item_kind;
begin
  if new.billing_mode not in ('none', 'service', 'package', 'grooming') then
    raise exception 'Modo de cobranca invalido';
  end if;

  if new.billing_mode = 'grooming' and new.appointment_type <> 'grooming' then
    raise exception 'Somente banho e tosa pode usar cobranca de grooming';
  end if;

  if new.appointment_type = 'grooming' and new.billing_mode = 'service' then
    raise exception 'Banho e tosa deve usar cobranca de grooming ou pacote';
  end if;

  if new.billing_mode = 'service' then
    if new.service_catalog_item_id is null or new.service_label is null or new.service_unit_price is null then
      raise exception 'Servico vinculado incompleto';
    end if;

    select kind
    into v_service_kind
    from public.catalog_items
    where id = new.service_catalog_item_id
      and clinic_id = new.clinic_id;

    if v_service_kind is null then
      raise exception 'Servico vinculado nao encontrado';
    end if;

    if v_service_kind <> 'service' then
      raise exception 'A cobranca por servico aceita apenas itens clinicos do catalogo';
    end if;

    new.customer_package_id := null;
    new.package_item_id := null;
    new.package_item_label := null;
    new.package_usage_quantity := coalesce(new.package_usage_quantity, 1);
  elsif new.billing_mode = 'package' then
    if new.customer_package_id is null or new.package_item_id is null then
      raise exception 'Pacote vinculado incompleto';
    end if;

    select customer_id, pet_id, status, package_id
    into v_package_customer_id, v_package_pet_id, v_package_status, v_package_id
    from public.customer_packages
    where id = new.customer_package_id
      and clinic_id = new.clinic_id;

    if v_package_customer_id is null then
      raise exception 'Pacote do cliente nao encontrado';
    end if;

    if v_package_customer_id <> new.customer_id then
      raise exception 'O pacote vinculado nao pertence a este cliente';
    end if;

    if v_package_pet_id is not null and v_package_pet_id <> new.pet_id then
      raise exception 'O pacote vinculado pertence a outro pet';
    end if;

    if v_package_status not in ('active', 'paused') then
      raise exception 'Somente pacotes ativos ou pausados podem ser vinculados';
    end if;

    select pi.package_id, ci.kind
    into v_package_id, v_item_kind
    from public.package_items pi
    join public.catalog_items ci
      on ci.id = pi.catalog_item_id
     and ci.clinic_id = pi.clinic_id
    where pi.id = new.package_item_id
      and pi.clinic_id = new.clinic_id;

    if v_package_id is null then
      raise exception 'Item do pacote nao encontrado';
    end if;

    if v_package_id <> (select package_id from public.customer_packages where id = new.customer_package_id) then
      raise exception 'O item selecionado nao pertence ao pacote vinculado';
    end if;

    if v_item_kind not in ('service', 'grooming') then
      raise exception 'Somente servicos ou banho e tosa podem ser consumidos por agendamento';
    end if;

    new.service_catalog_item_id := null;
    new.service_label := null;
    new.service_unit_price := null;
  else
    new.service_catalog_item_id := null;
    new.service_label := null;
    new.service_unit_price := null;
    new.customer_package_id := null;
    new.package_item_id := null;
    new.package_item_label := null;
    new.package_usage_quantity := coalesce(new.package_usage_quantity, 1);
  end if;

  if new.billing_mode <> 'grooming' then
    if new.appointment_type <> 'grooming' then
      new.grooming_service_mode := null;
      new.grooming_bath_catalog_item_id := null;
      new.grooming_bath_label := null;
      new.grooming_bath_price := null;
      new.grooming_trim_catalog_item_id := null;
      new.grooming_trim_label := null;
      new.grooming_trim_price := null;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_appointments_validate_billing_links on public.appointments;
create trigger trg_appointments_validate_billing_links
before insert or update of billing_mode, service_catalog_item_id, service_label, service_unit_price, customer_package_id, package_item_id, package_item_label, package_usage_quantity, appointment_type, customer_id, pet_id on public.appointments
for each row
execute function public.validate_appointment_billing_links();

create or replace function public.list_customer_package_balances(
  p_clinic_id uuid,
  p_customer_id uuid,
  p_pet_id uuid default null
)
returns table (
  customer_package_id uuid,
  package_id uuid,
  package_name text,
  package_code text,
  pet_id uuid,
  pet_name text,
  package_item_id uuid,
  catalog_item_id uuid,
  item_name text,
  item_kind public.catalog_item_kind,
  grooming_service_kind public.grooming_catalog_kind,
  included_quantity numeric,
  used_quantity numeric,
  remaining_quantity numeric,
  unit_price numeric,
  status public.customer_package_status,
  start_date date,
  expires_at date
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception 'Autenticacao obrigatoria';
  end if;

  if not public.is_active_member(p_clinic_id) then
    raise exception 'Permissao negada para consultar saldos de pacote';
  end if;

  return query
  with usage_totals as (
    select
      cpu.customer_package_id,
      cpu.package_item_id,
      sum(cpu.quantity_used) as used_quantity
    from public.customer_package_usages cpu
    where cpu.clinic_id = p_clinic_id
    group by cpu.customer_package_id, cpu.package_item_id
  )
  select
    cp.id as customer_package_id,
    cp.package_id,
    pkg.name as package_name,
    pkg.code as package_code,
    cp.pet_id,
    pet.name as pet_name,
    pi.id as package_item_id,
    pi.catalog_item_id,
    ci.name as item_name,
    ci.kind as item_kind,
    ci.grooming_service_kind,
    pi.quantity as included_quantity,
    coalesce(ut.used_quantity, 0) as used_quantity,
    greatest(pi.quantity - coalesce(ut.used_quantity, 0), 0) as remaining_quantity,
    pi.unit_price,
    cp.status,
    cp.start_date,
    cp.expires_at
  from public.customer_packages cp
  join public.packages pkg
    on pkg.id = cp.package_id
   and pkg.clinic_id = cp.clinic_id
  join public.package_items pi
    on pi.package_id = cp.package_id
   and pi.clinic_id = cp.clinic_id
  join public.catalog_items ci
    on ci.id = pi.catalog_item_id
   and ci.clinic_id = pi.clinic_id
  left join public.pets pet
    on pet.id = cp.pet_id
   and pet.clinic_id = cp.clinic_id
  left join usage_totals ut
    on ut.customer_package_id = cp.id
   and ut.package_item_id = pi.id
  where cp.clinic_id = p_clinic_id
    and cp.customer_id = p_customer_id
    and cp.status = 'active'
    and (p_pet_id is null or cp.pet_id is null or cp.pet_id = p_pet_id)
    and greatest(pi.quantity - coalesce(ut.used_quantity, 0), 0) > 0
  order by pkg.name asc, ci.name asc;
end;
$$;

create or replace function public.set_appointment_workflow_status(
  p_appointment_id uuid,
  p_next_status public.appointment_status,
  p_cancellation_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_appointment public.appointments%rowtype;
  v_package public.customer_packages%rowtype;
  v_package_item public.package_items%rowtype;
  v_remaining_quantity numeric(12,3);
  v_quote_id uuid;
  v_total numeric(12,2);
  v_points integer;
  v_has_package boolean := false;
  v_rule public.loyalty_rules%rowtype;
  v_account_id uuid;
  v_summary jsonb := '{}'::jsonb;
  v_pet_name text;
  v_item_description text;
begin
  if v_actor is null then
    raise exception 'Autenticacao obrigatoria para atualizar atendimento';
  end if;

  select *
  into v_appointment
  from public.appointments
  where id = p_appointment_id
  for update;

  if not found then
    raise exception 'Atendimento nao encontrado';
  end if;

  if not public.is_active_member(v_appointment.clinic_id)
     or not public.has_permission(v_appointment.clinic_id, 'agenda.write') then
    raise exception 'Permissao negada para atualizar atendimento';
  end if;

  if p_next_status = 'cancelled' and coalesce(char_length(trim(p_cancellation_reason)), 0) < 3 then
    raise exception 'Informe um motivo de cancelamento com pelo menos 3 caracteres';
  end if;

  if v_appointment.status = 'completed'
     and p_next_status <> 'completed'
     and (
       v_appointment.financial_quote_id is not null
       or exists (
         select 1
         from public.customer_package_usages cpu
         where cpu.clinic_id = v_appointment.clinic_id
           and cpu.appointment_id = v_appointment.id
       )
     ) then
    raise exception 'Atendimento concluido com vinculo financeiro ou consumo de pacote nao pode ser reaberto';
  end if;

  if v_appointment.status <> 'completed' and p_next_status = 'completed' then
    if v_appointment.billing_mode = 'package' then
      select *
      into v_package
      from public.customer_packages
      where id = v_appointment.customer_package_id
        and clinic_id = v_appointment.clinic_id
      for update;

      if not found then
        raise exception 'Pacote vinculado nao encontrado';
      end if;

      if v_package.status <> 'active' then
        raise exception 'Somente pacotes ativos podem ser consumidos';
      end if;

      if v_package.customer_id <> v_appointment.customer_id then
        raise exception 'O pacote vinculado nao pertence ao cliente do agendamento';
      end if;

      if v_package.pet_id is not null and v_package.pet_id <> v_appointment.pet_id then
        raise exception 'O pacote vinculado pertence a outro pet';
      end if;

      select *
      into v_package_item
      from public.package_items
      where id = v_appointment.package_item_id
        and clinic_id = v_appointment.clinic_id;

      if not found then
        raise exception 'Item do pacote nao encontrado';
      end if;

      if v_package_item.package_id <> v_package.package_id then
        raise exception 'O item selecionado nao pertence ao pacote vinculado';
      end if;

      select
        v_package_item.quantity - coalesce(sum(cpu.quantity_used), 0)
      into v_remaining_quantity
      from public.customer_package_usages cpu
      where cpu.clinic_id = v_appointment.clinic_id
        and cpu.customer_package_id = v_package.id
        and cpu.package_item_id = v_package_item.id;

      v_remaining_quantity := coalesce(v_remaining_quantity, v_package_item.quantity);

      if v_remaining_quantity < v_appointment.package_usage_quantity then
        raise exception 'Saldo insuficiente no pacote para concluir este atendimento';
      end if;

      insert into public.customer_package_usages (
        clinic_id,
        customer_package_id,
        appointment_id,
        package_item_id,
        pet_id,
        quantity_used,
        notes,
        created_by
      )
      values (
        v_appointment.clinic_id,
        v_package.id,
        v_appointment.id,
        v_package_item.id,
        v_appointment.pet_id,
        v_appointment.package_usage_quantity,
        null,
        v_actor
      );

      if not exists (
        select 1
        from public.package_items pi
        left join (
          select
            customer_package_id,
            package_item_id,
            sum(quantity_used) as used_quantity
          from public.customer_package_usages
          where clinic_id = v_appointment.clinic_id
            and customer_package_id = v_package.id
          group by customer_package_id, package_item_id
        ) usage_totals
          on usage_totals.customer_package_id = v_package.id
         and usage_totals.package_item_id = pi.id
        where pi.clinic_id = v_appointment.clinic_id
          and pi.package_id = v_package.package_id
          and greatest(pi.quantity - coalesce(usage_totals.used_quantity, 0), 0) > 0
      ) then
        update public.customer_packages
        set
          status = 'completed',
          completed_at = coalesce(completed_at, now()),
          cancelled_at = null,
          updated_at = now()
        where id = v_package.id
          and clinic_id = v_appointment.clinic_id;
      end if;

      v_summary := v_summary || jsonb_build_object(
        'customerPackageId', v_package.id,
        'packageItemId', v_package_item.id,
        'packageUsageQuantity', v_appointment.package_usage_quantity
      );
    elsif v_appointment.billing_mode in ('service', 'grooming') then
      select name
      into v_pet_name
      from public.pets
      where id = v_appointment.pet_id
        and clinic_id = v_appointment.clinic_id;

      insert into public.quotes (
        clinic_id,
        customer_id,
        pet_id,
        status,
        title,
        notes,
        origin_appointment_id,
        auto_generated_from_appointment,
        converted_at,
        converted_by,
        created_by
      )
      values (
        v_appointment.clinic_id,
        v_appointment.customer_id,
        v_appointment.pet_id,
        'converted',
        case
          when v_appointment.appointment_type = 'grooming' then coalesce('Banho e tosa - ' || v_pet_name, 'Banho e tosa')
          when v_appointment.appointment_type = 'consultation' then coalesce('Consulta - ' || v_pet_name, 'Consulta')
          when v_appointment.appointment_type = 'vaccine' then coalesce('Vacina - ' || v_pet_name, 'Vacina')
          when v_appointment.appointment_type = 'exam' then coalesce('Exame - ' || v_pet_name, 'Exame')
          else coalesce('Cirurgia - ' || v_pet_name, 'Cirurgia')
        end,
        concat_ws(E'\n', 'Gerado automaticamente a partir do agendamento concluido.', nullif(trim(v_appointment.notes), '')),
        v_appointment.id,
        true,
        now(),
        v_actor,
        v_actor
      )
      returning id into v_quote_id;

      if v_appointment.billing_mode = 'service' then
        v_item_description := coalesce(nullif(trim(v_appointment.service_label), ''), 'Servico');

        insert into public.quote_items (
          clinic_id,
          quote_id,
          item_type,
          catalog_item_id,
          description,
          quantity,
          unit_price,
          item_discount,
          created_by
        )
        values (
          v_appointment.clinic_id,
          v_quote_id,
          'service',
          v_appointment.service_catalog_item_id,
          v_item_description,
          1,
          coalesce(v_appointment.service_unit_price, 0),
          0,
          v_actor
        );
      else
        if v_appointment.grooming_service_mode in ('bath', 'bath_trim') then
          insert into public.quote_items (
            clinic_id,
            quote_id,
            item_type,
            catalog_item_id,
            description,
            quantity,
            unit_price,
            item_discount,
            created_by
          )
          values (
            v_appointment.clinic_id,
            v_quote_id,
            'grooming',
            v_appointment.grooming_bath_catalog_item_id,
            coalesce(nullif(trim(v_appointment.grooming_bath_label), ''), 'Banho'),
            1,
            coalesce(v_appointment.grooming_bath_price, 0),
            0,
            v_actor
          );
        end if;

        if v_appointment.grooming_service_mode in ('trim', 'bath_trim') then
          insert into public.quote_items (
            clinic_id,
            quote_id,
            item_type,
            catalog_item_id,
            description,
            quantity,
            unit_price,
            item_discount,
            created_by
          )
          values (
            v_appointment.clinic_id,
            v_quote_id,
            'grooming',
            v_appointment.grooming_trim_catalog_item_id,
            coalesce(nullif(trim(v_appointment.grooming_trim_label), ''), 'Tosa'),
            1,
            coalesce(v_appointment.grooming_trim_price, 0),
            0,
            v_actor
          );
        end if;
      end if;

      select total
      into v_total
      from public.quotes
      where id = v_quote_id;

      insert into public.loyalty_accounts (
        clinic_id,
        customer_id,
        created_by
      )
      values (
        v_appointment.clinic_id,
        v_appointment.customer_id,
        v_actor
      )
      on conflict (clinic_id, customer_id) do nothing;

      select id
      into v_account_id
      from public.loyalty_accounts
      where clinic_id = v_appointment.clinic_id
        and customer_id = v_appointment.customer_id;

      select *
      into v_rule
      from public.resolve_customer_loyalty_rule(v_appointment.clinic_id, v_appointment.customer_id);

      if found and v_account_id is not null then
        select exists (
          select 1
          from public.quote_items qi
          where qi.quote_id = v_quote_id
            and qi.item_type = 'package'
        )
        into v_has_package;

        v_points := floor(coalesce(v_total, 0) * v_rule.points_factor)::integer;

        if v_has_package then
          v_points := floor(v_points * v_rule.package_multiplier)::integer;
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
            v_appointment.clinic_id,
            v_account_id,
            'earn',
            v_points,
            'Pontos obtidos pela conversao automatica do atendimento',
            'quote_conversion',
            v_quote_id,
            now() + make_interval(days => v_rule.expiration_days),
            v_actor
          )
          on conflict do nothing;
        end if;
      end if;

      v_summary := v_summary || jsonb_build_object(
        'financialQuoteId', v_quote_id
      );
    end if;
  end if;

  update public.appointments
  set
    status = p_next_status,
    cancellation_reason = case when p_next_status = 'cancelled' then trim(p_cancellation_reason) else null end,
    financial_quote_id = coalesce(financial_quote_id, v_quote_id)
  where id = v_appointment.id
    and clinic_id = v_appointment.clinic_id;

  return jsonb_build_object(
    'appointmentId', v_appointment.id,
    'status', p_next_status,
    'billingMode', v_appointment.billing_mode
  ) || v_summary;
end;
$$;

alter table public.customer_package_usages enable row level security;

drop policy if exists customer_package_usages_select on public.customer_package_usages;
drop policy if exists customer_package_usages_insert on public.customer_package_usages;
drop policy if exists customer_package_usages_update on public.customer_package_usages;
drop policy if exists customer_package_usages_delete on public.customer_package_usages;

create policy customer_package_usages_select
on public.customer_package_usages
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'agenda.read')
    or public.has_permission(clinic_id, 'agenda.write')
    or public.has_permission(clinic_id, 'packages.manage')
    or public.has_permission(clinic_id, 'customers.read')
  )
);

create policy customer_package_usages_insert
on public.customer_package_usages
for insert
with check (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'agenda.write')
    or public.has_permission(clinic_id, 'packages.manage')
  )
);

create policy customer_package_usages_update
on public.customer_package_usages
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);

create policy customer_package_usages_delete
on public.customer_package_usages
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);

revoke all on function public.list_customer_package_balances(uuid, uuid, uuid) from public;
grant execute on function public.list_customer_package_balances(uuid, uuid, uuid) to authenticated;

revoke all on function public.set_appointment_workflow_status(uuid, public.appointment_status, text) from public;
grant execute on function public.set_appointment_workflow_status(uuid, public.appointment_status, text) to authenticated;

commit;
