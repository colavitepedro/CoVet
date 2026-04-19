create table if not exists public.quote_acceptances (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  quote_id uuid not null,
  signer_name text not null,
  signer_document text,
  signature_svg text not null,
  accepted_at timestamptz not null default now(),
  accepted_by uuid not null references auth.users(id),
  device_label text,
  created_at timestamptz not null default now(),
  constraint quote_acceptances_quote_clinic_fk
    foreign key (quote_id, clinic_id)
    references public.quotes(id, clinic_id)
    on delete cascade,
  constraint quote_acceptances_quote_unique unique (quote_id),
  constraint quote_acceptances_signer_name_chk
    check (length(btrim(signer_name)) >= 2),
  constraint quote_acceptances_signature_svg_chk
    check (length(btrim(signature_svg)) >= 24)
);

create index if not exists quote_acceptances_clinic_accepted_idx
  on public.quote_acceptances (clinic_id, accepted_at desc);

create index if not exists quote_acceptances_quote_idx
  on public.quote_acceptances (clinic_id, quote_id);

alter table public.quote_acceptances enable row level security;

drop policy if exists quote_acceptances_select_authorized on public.quote_acceptances;
drop policy if exists quote_acceptances_insert_authorized on public.quote_acceptances;

create policy quote_acceptances_select_authorized
on public.quote_acceptances
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'quotes.read')
    or public.has_permission(clinic_id, 'quotes.write')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
);

create policy quote_acceptances_insert_authorized
on public.quote_acceptances
for insert
with check (
  public.is_active_member(clinic_id)
  and accepted_by = auth.uid()
  and (
    public.has_permission(clinic_id, 'quotes.write')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
);

create or replace function public.audit_quote_acceptance_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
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
    coalesce(auth.uid(), new.accepted_by),
    'quote.accepted',
    'quote_acceptance',
    new.id,
    jsonb_strip_nulls(
      jsonb_build_object(
        'quote_id', new.quote_id,
        'signer_name', new.signer_name,
        'signer_document', new.signer_document,
        'device_label', new.device_label,
        'accepted_at', new.accepted_at
      )
    )
  );

  return new;
end;
$$;

drop trigger if exists trg_quote_acceptances_audit on public.quote_acceptances;
create trigger trg_quote_acceptances_audit
after insert on public.quote_acceptances
for each row
execute function public.audit_quote_acceptance_changes();
