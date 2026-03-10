begin;

alter table public.clinics
  add column if not exists notification_sender_mode text not null default 'clinic',
  add column if not exists notification_sender_name text,
  add column if not exists notification_sender_email text,
  add column if not exists notification_reply_to_email text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'clinics_notification_sender_mode_chk'
      and conrelid = 'public.clinics'::regclass
  ) then
    alter table public.clinics
      add constraint clinics_notification_sender_mode_chk
      check (notification_sender_mode in ('clinic', 'custom')) not valid;
  end if;
end $$;

commit;
