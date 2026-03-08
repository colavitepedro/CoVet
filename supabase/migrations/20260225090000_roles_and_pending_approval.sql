begin;

insert into public.roles (code, name, description, is_system)
values
  ('ADMIN', 'Administrador', 'Acesso total ao sistema e à gestão de usuários.', true),
  ('FUNCIONARIO', 'Funcionário', 'Operação diária da clínica sem gestão de usuários.', true),
  ('ESTAGIARIO', 'Estagiário', 'Acesso supervisionado com permissões reduzidas.', true)
on conflict (code) do update
set
  name = excluded.name,
  description = excluded.description,
  is_system = true,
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

delete from public.role_permissions rp
using public.roles r
where rp.role_id = r.id
  and r.code in ('ADMIN', 'FUNCIONARIO', 'ESTAGIARIO');

insert into public.role_permissions (role_id, permission_id)
select
  r.id,
  p.id
from (
  values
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
    ('FUNCIONARIO', 'catalog.manage'),
    ('FUNCIONARIO', 'agenda.read'),
    ('FUNCIONARIO', 'agenda.write'),
    ('FUNCIONARIO', 'appointments.cancel'),
    ('FUNCIONARIO', 'customers.read'),
    ('FUNCIONARIO', 'customers.write'),
    ('FUNCIONARIO', 'pets.read'),
    ('FUNCIONARIO', 'pets.write'),
    ('FUNCIONARIO', 'quotes.read'),
    ('FUNCIONARIO', 'quotes.write'),
    ('FUNCIONARIO', 'quotes.convert'),
    ('FUNCIONARIO', 'vaccines.read'),
    ('FUNCIONARIO', 'vaccines.write'),
    ('FUNCIONARIO', 'stock.read'),
    ('FUNCIONARIO', 'stock.manage'),
    ('FUNCIONARIO', 'reports.read'),
    ('FUNCIONARIO', 'loyalty.use'),
    ('FUNCIONARIO', 'finance.read'),
    ('ESTAGIARIO', 'agenda.read'),
    ('ESTAGIARIO', 'customers.read'),
    ('ESTAGIARIO', 'pets.read'),
    ('ESTAGIARIO', 'quotes.read'),
    ('ESTAGIARIO', 'vaccines.read'),
    ('ESTAGIARIO', 'stock.read')
) as mapping(role_code, permission_code)
join public.roles r
  on r.code = mapping.role_code
join public.permissions p
  on p.code = mapping.permission_code
on conflict do nothing;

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
    coalesce(new.raw_user_meta_data ->> 'requested_role', 'FUNCIONARIO')
  );

  if v_requested_role_code not in ('ESTAGIARIO', 'FUNCIONARIO') then
    v_requested_role_code := 'FUNCIONARIO';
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
    where code = 'FUNCIONARIO'
    limit 1;
  end if;

  if v_role_id is null then
    raise exception 'Role FUNCIONARIO não configurada';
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

drop trigger if exists trg_auth_users_enqueue_pending_membership on auth.users;
create trigger trg_auth_users_enqueue_pending_membership
after insert on auth.users
for each row
execute function public.enqueue_pending_membership_from_signup();

commit;
