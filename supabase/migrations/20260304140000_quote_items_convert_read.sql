begin;

drop policy if exists quote_items_select on public.quote_items;

create policy quote_items_select
on public.quote_items
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'quotes.read')
    or public.has_permission(clinic_id, 'quotes.write')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
);

commit;
