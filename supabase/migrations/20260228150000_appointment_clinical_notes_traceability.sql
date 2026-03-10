begin;

create table if not exists public.appointment_clinical_notes (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  appointment_id uuid not null,
  note_type text not null default 'evolution',
  note text not null,
  is_private boolean not null default false,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinic_id),
  constraint appointment_clinical_notes_appointment_clinic_fk
    foreign key (appointment_id, clinic_id)
    references public.appointments(id, clinic_id)
    on delete cascade,
  constraint appointment_clinical_notes_note_length_chk
    check (char_length(trim(note)) >= 3)
);

create index if not exists appointment_clinical_notes_appointment_idx
  on public.appointment_clinical_notes (clinic_id, appointment_id, created_at desc);

alter table public.appointment_clinical_notes enable row level security;
drop policy if exists appointment_clinical_notes_select on public.appointment_clinical_notes;
drop policy if exists appointment_clinical_notes_insert on public.appointment_clinical_notes;
drop policy if exists appointment_clinical_notes_update on public.appointment_clinical_notes;
drop policy if exists appointment_clinical_notes_delete on public.appointment_clinical_notes;

create policy appointment_clinical_notes_select
on public.appointment_clinical_notes
for select
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'agenda.read')
);

create policy appointment_clinical_notes_insert
on public.appointment_clinical_notes
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'agenda.write')
);

create policy appointment_clinical_notes_update
on public.appointment_clinical_notes
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'agenda.write')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'agenda.write')
);

create policy appointment_clinical_notes_delete
on public.appointment_clinical_notes
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'agenda.write')
);

create or replace function public.audit_appointment_clinical_notes_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_events (
      clinic_id,
      actor_user_id,
      event_type,
      entity_type,
      entity_id,
      payload
    )
    values (
      new.clinic_id,
      coalesce(auth.uid(), new.created_by),
      'clinical_note.created',
      'appointment_clinical_note',
      new.id,
      jsonb_build_object(
        'appointment_id', new.appointment_id,
        'note_type', new.note_type,
        'is_private', new.is_private
      )
    );
    return new;
  end if;

  if old.note is distinct from new.note
     or old.note_type is distinct from new.note_type
     or old.is_private is distinct from new.is_private then
    insert into public.audit_events (
      clinic_id,
      actor_user_id,
      event_type,
      entity_type,
      entity_id,
      payload
    )
    values (
      new.clinic_id,
      coalesce(auth.uid(), new.created_by),
      'clinical_note.updated',
      'appointment_clinical_note',
      new.id,
      jsonb_build_object(
        'appointment_id', new.appointment_id,
        'note_type', new.note_type,
        'is_private', new.is_private
      )
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_appointment_clinical_notes_updated_at on public.appointment_clinical_notes;
create trigger trg_appointment_clinical_notes_updated_at
before update on public.appointment_clinical_notes
for each row
execute function public.set_updated_at();

drop trigger if exists trg_appointment_clinical_notes_audit on public.appointment_clinical_notes;
create trigger trg_appointment_clinical_notes_audit
after insert or update on public.appointment_clinical_notes
for each row
execute function public.audit_appointment_clinical_notes_changes();

commit;
