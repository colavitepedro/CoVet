begin;

alter table public.clinics
  add column if not exists theme_id text;

alter table public.clinics
  alter column theme_id set default 'oceano';

update public.clinics
set theme_id = 'oceano'
where theme_id is null
   or theme_id not in ('oceano', 'esmeralda', 'terracota', 'grafite', 'lagoa');

alter table public.clinics
  alter column theme_id set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'clinics_theme_id_chk'
      and conrelid = 'public.clinics'::regclass
  ) then
    alter table public.clinics
      add constraint clinics_theme_id_chk
      check (theme_id in ('oceano', 'esmeralda', 'terracota', 'grafite', 'lagoa'));
  end if;
end $$;

commit;
