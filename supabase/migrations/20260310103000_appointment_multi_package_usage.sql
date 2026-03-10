begin;

alter table public.appointments
  add column if not exists package_usage_items jsonb not null default '[]'::jsonb;

update public.appointments
set package_usage_items = jsonb_build_array(
  jsonb_build_object(
    'packageItemId', package_item_id,
    'packageItemLabel', package_item_label,
    'quantity', coalesce(package_usage_quantity, 1)
  )
)
where billing_mode = 'package'
  and package_item_id is not null
  and (
    package_usage_items is null
    or jsonb_typeof(package_usage_items) <> 'array'
    or jsonb_array_length(package_usage_items) = 0
  );

update public.appointments
set package_usage_items = '[]'::jsonb
where billing_mode <> 'package'
  and (
    package_usage_items is null
    or jsonb_typeof(package_usage_items) <> 'array'
    or jsonb_array_length(package_usage_items) > 0
  );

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
  v_customer_package_package_id uuid;
  v_package_item_package_id uuid;
  v_item_kind public.catalog_item_kind;
  v_item_name text;
  v_usage_item jsonb;
  v_usage_package_item_id uuid;
  v_usage_quantity numeric(12,3);
  v_usage_label text;
  v_normalized_package_items jsonb := '[]'::jsonb;
  v_seen_item_ids uuid[] := array[]::uuid[];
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

  new.package_usage_items := coalesce(new.package_usage_items, '[]'::jsonb);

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
    new.package_usage_items := '[]'::jsonb;
  elsif new.billing_mode = 'package' then
    if new.customer_package_id is null then
      raise exception 'Pacote vinculado incompleto';
    end if;

    select customer_id, pet_id, status, package_id
    into v_package_customer_id, v_package_pet_id, v_package_status, v_customer_package_package_id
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

    if jsonb_typeof(new.package_usage_items) <> 'array' then
      raise exception 'Itens do pacote invalidos';
    end if;

    if jsonb_array_length(new.package_usage_items) = 0 then
      if new.package_item_id is null then
        raise exception 'Selecione pelo menos um item do pacote';
      end if;

      new.package_usage_items := jsonb_build_array(
        jsonb_build_object(
          'packageItemId', new.package_item_id,
          'packageItemLabel', new.package_item_label,
          'quantity', coalesce(new.package_usage_quantity, 1)
        )
      );
    end if;

    new.package_item_id := null;
    new.package_item_label := null;
    new.package_usage_quantity := null;

    for v_usage_item in
      select value
      from jsonb_array_elements(new.package_usage_items)
    loop
      begin
        v_usage_package_item_id := nullif(trim(v_usage_item ->> 'packageItemId'), '')::uuid;
      exception
        when invalid_text_representation then
          raise exception 'Item do pacote invalido';
      end;

      begin
        v_usage_quantity := nullif(trim(v_usage_item ->> 'quantity'), '')::numeric;
      exception
        when invalid_text_representation then
          raise exception 'Quantidade do item do pacote invalida';
      end;

      if v_usage_package_item_id is null or v_usage_quantity is null or v_usage_quantity <= 0 then
        raise exception 'Cada item do pacote precisa de item e quantidade validos';
      end if;

      if array_position(v_seen_item_ids, v_usage_package_item_id) is not null then
        raise exception 'Cada item do pacote pode ser usado apenas uma vez por atendimento';
      end if;

      select
        pi.package_id,
        ci.kind,
        ci.name
      into v_package_item_package_id, v_item_kind, v_item_name
      from public.package_items pi
      join public.catalog_items ci
        on ci.id = pi.catalog_item_id
       and ci.clinic_id = pi.clinic_id
      where pi.id = v_usage_package_item_id
        and pi.clinic_id = new.clinic_id;

      if v_package_item_package_id is null then
        raise exception 'Item do pacote nao encontrado';
      end if;

      if v_package_item_package_id <> v_customer_package_package_id then
        raise exception 'O item selecionado nao pertence ao pacote vinculado';
      end if;

      if v_item_kind not in ('service', 'grooming') then
        raise exception 'Somente servicos ou banho e tosa podem ser consumidos por agendamento';
      end if;

      v_usage_label := coalesce(nullif(trim(v_usage_item ->> 'packageItemLabel'), ''), v_item_name);
      v_normalized_package_items := v_normalized_package_items || jsonb_build_array(
        jsonb_build_object(
          'packageItemId', v_usage_package_item_id,
          'packageItemLabel', v_usage_label,
          'quantity', v_usage_quantity
        )
      );
      v_seen_item_ids := array_append(v_seen_item_ids, v_usage_package_item_id);

      if array_length(v_seen_item_ids, 1) = 1 then
        new.package_item_id := v_usage_package_item_id;
        new.package_item_label := v_usage_label;
        new.package_usage_quantity := v_usage_quantity;
      end if;
    end loop;

    if jsonb_array_length(v_normalized_package_items) = 0 then
      raise exception 'Selecione pelo menos um item do pacote';
    end if;

    new.package_usage_items := v_normalized_package_items;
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
    new.package_usage_items := '[]'::jsonb;
  end if;

  if new.billing_mode <> 'grooming' and new.appointment_type <> 'grooming' then
    new.grooming_service_mode := null;
    new.grooming_bath_catalog_item_id := null;
    new.grooming_bath_label := null;
    new.grooming_bath_price := null;
    new.grooming_trim_catalog_item_id := null;
    new.grooming_trim_label := null;
    new.grooming_trim_price := null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_appointments_validate_billing_links on public.appointments;
create trigger trg_appointments_validate_billing_links
before insert or update of billing_mode, service_catalog_item_id, service_label, service_unit_price, customer_package_id, package_item_id, package_item_label, package_usage_quantity, package_usage_items, appointment_type, customer_id, pet_id on public.appointments
for each row
execute function public.validate_appointment_billing_links();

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
  v_usage_items jsonb := '[]'::jsonb;
  v_usage_item jsonb;
  v_usage_package_item_id uuid;
  v_usage_quantity numeric(12,3);
  v_usage_count integer := 0;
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

      v_usage_items := coalesce(v_appointment.package_usage_items, '[]'::jsonb);
      if jsonb_typeof(v_usage_items) <> 'array' then
        v_usage_items := '[]'::jsonb;
      end if;

      if jsonb_array_length(v_usage_items) = 0 and v_appointment.package_item_id is not null then
        v_usage_items := jsonb_build_array(
          jsonb_build_object(
            'packageItemId', v_appointment.package_item_id,
            'packageItemLabel', v_appointment.package_item_label,
            'quantity', coalesce(v_appointment.package_usage_quantity, 1)
          )
        );
      end if;

      if jsonb_array_length(v_usage_items) = 0 then
        raise exception 'Nenhum item do pacote foi vinculado a este atendimento';
      end if;

      for v_usage_item in
        select value
        from jsonb_array_elements(v_usage_items)
      loop
        begin
          v_usage_package_item_id := nullif(trim(v_usage_item ->> 'packageItemId'), '')::uuid;
        exception
          when invalid_text_representation then
            raise exception 'Item do pacote invalido';
        end;

        begin
          v_usage_quantity := nullif(trim(v_usage_item ->> 'quantity'), '')::numeric;
        exception
          when invalid_text_representation then
            raise exception 'Quantidade do item do pacote invalida';
        end;

        if v_usage_package_item_id is null or v_usage_quantity is null or v_usage_quantity <= 0 then
          raise exception 'Cada item do pacote precisa de item e quantidade validos';
        end if;

        select *
        into v_package_item
        from public.package_items
        where id = v_usage_package_item_id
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

        if v_remaining_quantity < v_usage_quantity then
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
          v_usage_quantity,
          null,
          v_actor
        );

        v_usage_count := v_usage_count + 1;
      end loop;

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
        'packageItemId', v_appointment.package_item_id,
        'packageUsageQuantity', v_appointment.package_usage_quantity,
        'packageUsageCount', v_usage_count,
        'packageUsageItems', v_usage_items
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

commit;
