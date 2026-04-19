begin;

alter table public.notification_templates
  drop constraint if exists notification_templates_channel_check;

alter table public.notification_templates
  add constraint notification_templates_channel_check
  check (channel in ('email', 'whatsapp', 'push'));

alter table public.notification_jobs
  drop constraint if exists notification_jobs_channel_check;

alter table public.notification_jobs
  add constraint notification_jobs_channel_check
  check (channel in ('email', 'whatsapp', 'push'));

create table if not exists public.mobile_device_tokens (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('android', 'ios', 'web', 'unknown')),
  fcm_token text not null,
  device_label text,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, user_id, fcm_token)
);

create index if not exists mobile_device_tokens_clinic_user_idx
  on public.mobile_device_tokens (clinic_id, user_id, revoked_at, last_seen_at desc);

create index if not exists mobile_device_tokens_fcm_token_idx
  on public.mobile_device_tokens (fcm_token);

create table if not exists public.mobile_notification_preferences (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  push_enabled boolean not null default true,
  appointment_updates boolean not null default true,
  quote_updates boolean not null default true,
  operational_alerts boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, user_id)
);

drop trigger if exists trg_mobile_device_tokens_updated_at on public.mobile_device_tokens;
create trigger trg_mobile_device_tokens_updated_at
before update on public.mobile_device_tokens
for each row
execute function public.set_updated_at();

drop trigger if exists trg_mobile_notification_preferences_updated_at on public.mobile_notification_preferences;
create trigger trg_mobile_notification_preferences_updated_at
before update on public.mobile_notification_preferences
for each row
execute function public.set_updated_at();

alter table public.mobile_device_tokens enable row level security;
alter table public.mobile_notification_preferences enable row level security;

drop policy if exists mobile_device_tokens_select_self on public.mobile_device_tokens;
drop policy if exists mobile_device_tokens_insert_self on public.mobile_device_tokens;
drop policy if exists mobile_device_tokens_update_self on public.mobile_device_tokens;
drop policy if exists mobile_device_tokens_delete_self on public.mobile_device_tokens;

create policy mobile_device_tokens_select_self
on public.mobile_device_tokens
for select
using (
  user_id = auth.uid()
  and public.is_active_member(clinic_id)
);

create policy mobile_device_tokens_insert_self
on public.mobile_device_tokens
for insert
with check (
  user_id = auth.uid()
  and public.is_active_member(clinic_id)
);

create policy mobile_device_tokens_update_self
on public.mobile_device_tokens
for update
using (
  user_id = auth.uid()
  and public.is_active_member(clinic_id)
)
with check (
  user_id = auth.uid()
  and public.is_active_member(clinic_id)
);

create policy mobile_device_tokens_delete_self
on public.mobile_device_tokens
for delete
using (
  user_id = auth.uid()
  and public.is_active_member(clinic_id)
);

drop policy if exists mobile_notification_preferences_select_self on public.mobile_notification_preferences;
drop policy if exists mobile_notification_preferences_insert_self on public.mobile_notification_preferences;
drop policy if exists mobile_notification_preferences_update_self on public.mobile_notification_preferences;

create policy mobile_notification_preferences_select_self
on public.mobile_notification_preferences
for select
using (
  user_id = auth.uid()
  and public.is_active_member(clinic_id)
);

create policy mobile_notification_preferences_insert_self
on public.mobile_notification_preferences
for insert
with check (
  user_id = auth.uid()
  and public.is_active_member(clinic_id)
);

create policy mobile_notification_preferences_update_self
on public.mobile_notification_preferences
for update
using (
  user_id = auth.uid()
  and public.is_active_member(clinic_id)
)
with check (
  user_id = auth.uid()
  and public.is_active_member(clinic_id)
);

commit;
