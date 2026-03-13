begin;

create or replace function public.list_clinic_user_directory(p_clinic_id uuid)
returns table (
  user_id uuid,
  full_name text,
  email text,
  membership_status text
)
language sql
security definer
set search_path = public, auth
as $$
  with ranked_memberships as (
    select distinct on (membership.user_id)
      membership.user_id,
      membership.status,
      membership.invited_email,
      membership.created_at,
      membership.activated_at,
      membership.revoked_at
    from public.clinic_memberships membership
    where membership.clinic_id = p_clinic_id
      and public.is_active_member(p_clinic_id)
    order by
      membership.user_id,
      case membership.status
        when 'active' then 0
        when 'invited' then 1
        else 2
      end,
      coalesce(membership.activated_at, membership.created_at, membership.revoked_at) desc nulls last,
      membership.created_at desc
  )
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
    membership.status::text as membership_status
  from ranked_memberships membership
  join auth.users "user"
    on "user".id = membership.user_id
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

grant execute on function public.list_clinic_user_directory(uuid) to authenticated;

commit;
