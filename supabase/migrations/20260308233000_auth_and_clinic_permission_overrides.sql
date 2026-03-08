begin;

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

drop trigger if exists trg_clinic_role_permissions_updated_at on public.clinic_role_permissions;
create trigger trg_clinic_role_permissions_updated_at
before update on public.clinic_role_permissions
for each row
execute function public.set_updated_at();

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

revoke all on function public.set_clinic_role_permission(uuid, uuid, text, boolean) from public;
grant execute on function public.set_clinic_role_permission(uuid, uuid, text, boolean) to authenticated;

alter table public.clinic_role_permissions enable row level security;
drop policy if exists clinic_role_permissions_select_member on public.clinic_role_permissions;
create policy clinic_role_permissions_select_member
on public.clinic_role_permissions
for select
using (public.is_active_member(clinic_id));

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

commit;
