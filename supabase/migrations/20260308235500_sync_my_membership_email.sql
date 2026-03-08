create or replace function public.sync_my_membership_email(p_email text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_email text := nullif(btrim(p_email), '');
  v_updated integer := 0;
begin
  if v_actor is null then
    raise exception 'Autenticação obrigatória para atualizar o e-mail do perfil';
  end if;

  if v_email is null then
    raise exception 'E-mail obrigatório para sincronizar o perfil';
  end if;

  update public.clinic_memberships
  set
    invited_email = v_email,
    updated_at = now()
  where user_id = v_actor
    and invited_email is distinct from v_email;

  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

grant execute on function public.sync_my_membership_email(text) to authenticated;
