alter table public.loyalty_rules
  drop constraint if exists loyalty_rules_clinic_id_key;

alter table public.loyalty_rules
  add column if not exists name text;

alter table public.loyalty_rules
  add column if not exists is_default boolean not null default false;

update public.loyalty_rules
set
  name = coalesce(nullif(btrim(name), ''), 'Regra padrão'),
  is_default = true
where name is null
   or btrim(name) = '';

alter table public.loyalty_rules
  alter column name set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'loyalty_rules_id_clinic_key'
  ) then
    alter table public.loyalty_rules
      add constraint loyalty_rules_id_clinic_key unique (id, clinic_id);
  end if;
end;
$$;

create unique index if not exists loyalty_rules_clinic_name_idx
on public.loyalty_rules (clinic_id, name);

create unique index if not exists loyalty_rules_default_idx
on public.loyalty_rules (clinic_id)
where is_default;

alter table public.customers
  add column if not exists loyalty_rule_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'customers_loyalty_rule_clinic_fk'
  ) then
    alter table public.customers
      add constraint customers_loyalty_rule_clinic_fk
        foreign key (loyalty_rule_id, clinic_id)
        references public.loyalty_rules(id, clinic_id)
        on delete set null;
  end if;
end;
$$;

create index if not exists customers_clinic_loyalty_rule_idx
on public.customers (clinic_id, loyalty_rule_id);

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

revoke all on function public.set_default_loyalty_rule(uuid) from public;
grant execute on function public.set_default_loyalty_rule(uuid) to authenticated;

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
    raise exception 'Regra de fidelidade não configurada para o cliente nem para a clínica';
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
    raise exception 'Nenhum desconto disponível para este resgate';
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
    coalesce(v_reason, 'Crédito manual de fidelidade'),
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
        'reason', coalesce(v_reason, 'Crédito manual de fidelidade'),
        'balance_after', v_account.points_balance + p_points,
        'expires_at', v_expires_at
      )
    )
  );

  return v_ledger_id;
end;
$$;
