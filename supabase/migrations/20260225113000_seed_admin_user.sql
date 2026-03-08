begin;

do $$
declare
  v_user_id uuid;
  v_admin_role_id uuid;
  v_clinic_id uuid;
begin
  select id
  into v_user_id
  from auth.users
  where lower(email) = lower('admin@example.com')
  limit 1;

  if v_user_id is null then
    raise exception 'Usuário admin@example.com não encontrado em auth.users';
  end if;

  update auth.users
  set
    email_confirmed_at = coalesce(email_confirmed_at, now()),
    raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"requested_role":"ADMIN"}'::jsonb,
    updated_at = now()
  where id = v_user_id;

  select id
  into v_admin_role_id
  from public.roles
  where code = 'ADMIN'
  limit 1;

  if v_admin_role_id is null then
    raise exception 'Perfil ADMIN não encontrado';
  end if;

  select id
  into v_clinic_id
  from public.clinics
  order by created_at asc
  limit 1;

  if v_clinic_id is null then
    insert into public.clinics (
      name,
      is_active,
      created_by
    )
    values (
      'CoVet',
      true,
      v_user_id
    )
    returning id into v_clinic_id;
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
    v_user_id,
    v_admin_role_id,
    'active',
    'admin@example.com',
    v_user_id,
    now(),
    null,
    v_user_id
  )
  on conflict (clinic_id, user_id) do update
  set
    role_id = excluded.role_id,
    status = 'active',
    invited_email = excluded.invited_email,
    invited_by = excluded.invited_by,
    activated_at = now(),
    revoked_at = null,
    updated_at = now();
end;
$$;

commit;
