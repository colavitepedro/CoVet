begin;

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
  from public.loyalty_rules
  where clinic_id = v_customer.clinic_id
    and is_active = true
  limit 1;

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

commit;
