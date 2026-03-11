begin;

create or replace function public.list_clinic_professionals(p_clinic_id uuid)
returns table (
  user_id uuid,
  full_name text,
  email text,
  role_code text,
  role_name text
)
language sql
security definer
set search_path = public, auth
as $$
  select
    membership.user_id,
    coalesce(
      nullif(btrim("user".raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim("user".raw_user_meta_data ->> 'name'), ''),
      nullif(btrim("user".raw_user_meta_data ->> 'display_name'), ''),
      nullif(
        btrim(
          initcap(
            replace(
              replace(
                replace(split_part(coalesce(membership.invited_email, "user".email, ''), '@', 1), '.', ' '),
                '_',
                ' '
              ),
              '-',
              ' '
            )
          )
        ),
        ''
      )
    ) as full_name,
    coalesce(nullif(btrim(membership.invited_email), ''), "user".email) as email,
    role.code as role_code,
    role.name as role_name
  from public.clinic_memberships membership
  join auth.users "user"
    on "user".id = membership.user_id
  left join public.roles role
    on role.id = membership.role_id
  where membership.clinic_id = p_clinic_id
    and membership.status = 'active'
    and public.is_active_member(p_clinic_id)
  order by
    coalesce(
      nullif(btrim("user".raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim("user".raw_user_meta_data ->> 'name'), ''),
      nullif(btrim("user".raw_user_meta_data ->> 'display_name'), ''),
      nullif(
        btrim(
          initcap(
            replace(
              replace(
                replace(split_part(coalesce(membership.invited_email, "user".email, ''), '@', 1), '.', ' '),
                '_',
                ' '
              ),
              '-',
              ' '
            )
          )
        ),
        ''
      ),
      "user".email,
      membership.user_id::text
    ) asc;
$$;

grant execute on function public.list_clinic_professionals(uuid) to authenticated;

commit;
