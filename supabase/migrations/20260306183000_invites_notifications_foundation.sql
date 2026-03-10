begin;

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

alter table public.notification_templates enable row level security;
alter table public.notification_jobs enable row level security;
alter table public.notification_deliveries enable row level security;

drop policy if exists notification_templates_select on public.notification_templates;
drop policy if exists notification_templates_manage on public.notification_templates;
drop policy if exists notification_jobs_select on public.notification_jobs;
drop policy if exists notification_jobs_insert on public.notification_jobs;
drop policy if exists notification_jobs_update on public.notification_jobs;
drop policy if exists notification_deliveries_select on public.notification_deliveries;
drop policy if exists notification_deliveries_insert on public.notification_deliveries;

create policy notification_templates_select
on public.notification_templates
for select
using (public.is_active_member(clinic_id));

create policy notification_templates_manage
on public.notification_templates
for all
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'clinic.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'clinic.manage')
);

create policy notification_jobs_select
on public.notification_jobs
for select
using (public.is_active_member(clinic_id));

create policy notification_jobs_insert
on public.notification_jobs
for insert
with check (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'clinic.manage')
    or public.has_permission(clinic_id, 'quotes.write')
    or public.has_permission(clinic_id, 'quotes.convert')
    or public.has_permission(clinic_id, 'agenda.write')
  )
);

create policy notification_jobs_update
on public.notification_jobs
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'clinic.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'clinic.manage')
);

create policy notification_deliveries_select
on public.notification_deliveries
for select
using (public.is_active_member(clinic_id));

create policy notification_deliveries_insert
on public.notification_deliveries
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'clinic.manage')
);

commit;