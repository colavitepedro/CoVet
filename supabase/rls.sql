begin;

alter table public.roles enable row level security;
drop policy if exists roles_select_authenticated on public.roles;
create policy roles_select_authenticated
on public.roles
for select
using (auth.role() = 'authenticated');

alter table public.permissions enable row level security;
drop policy if exists permissions_select_authenticated on public.permissions;
create policy permissions_select_authenticated
on public.permissions
for select
using (auth.role() = 'authenticated');

alter table public.role_permissions enable row level security;
drop policy if exists role_permissions_select_authenticated on public.role_permissions;
create policy role_permissions_select_authenticated
on public.role_permissions
for select
using (auth.role() = 'authenticated');

alter table public.clinic_role_permissions enable row level security;
drop policy if exists clinic_role_permissions_select_member on public.clinic_role_permissions;
create policy clinic_role_permissions_select_member
on public.clinic_role_permissions
for select
using (public.is_active_member(clinic_id));

alter table public.clinics enable row level security;
drop policy if exists clinics_select_member on public.clinics;
drop policy if exists clinics_insert_owner on public.clinics;
drop policy if exists clinics_update_admin on public.clinics;
drop policy if exists clinics_delete_admin on public.clinics;
create policy clinics_select_member
on public.clinics
for select
using (public.is_active_member(id));
create policy clinics_insert_owner
on public.clinics
for insert
with check (auth.uid() is not null and auth.uid() = created_by);
create policy clinics_update_admin
on public.clinics
for update
using (public.is_active_member(id) and public.has_permission(id, 'clinic.manage'))
with check (public.is_active_member(id) and public.has_permission(id, 'clinic.manage'));
create policy clinics_delete_admin
on public.clinics
for delete
using (public.is_active_member(id) and public.has_permission(id, 'clinic.manage'));

alter table public.clinic_memberships enable row level security;
drop policy if exists clinic_memberships_select_self_or_admin on public.clinic_memberships;
drop policy if exists clinic_memberships_insert_admin on public.clinic_memberships;
drop policy if exists clinic_memberships_update_admin on public.clinic_memberships;
drop policy if exists clinic_memberships_delete_admin on public.clinic_memberships;
create policy clinic_memberships_select_self_or_admin
on public.clinic_memberships
for select
using (
  user_id = auth.uid()
  or (
    public.is_active_member(clinic_id)
    and public.has_permission(clinic_id, 'users.manage')
  )
);
create policy clinic_memberships_insert_admin
on public.clinic_memberships
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'users.manage')
);
create policy clinic_memberships_update_admin
on public.clinic_memberships
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'users.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'users.manage')
);
create policy clinic_memberships_delete_admin
on public.clinic_memberships
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'users.manage')
);

alter table public.clinic_invitations enable row level security;
drop policy if exists clinic_invitations_select_admin on public.clinic_invitations;
drop policy if exists clinic_invitations_insert_admin on public.clinic_invitations;
drop policy if exists clinic_invitations_update_admin on public.clinic_invitations;
drop policy if exists clinic_invitations_delete_admin on public.clinic_invitations;
create policy clinic_invitations_select_admin
on public.clinic_invitations
for select
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'users.manage')
);
create policy clinic_invitations_insert_admin
on public.clinic_invitations
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'users.manage')
);
create policy clinic_invitations_update_admin
on public.clinic_invitations
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'users.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'users.manage')
);
create policy clinic_invitations_delete_admin
on public.clinic_invitations
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'users.manage')
);

alter table public.customers enable row level security;
drop policy if exists customers_select on public.customers;
drop policy if exists customers_insert on public.customers;
drop policy if exists customers_update on public.customers;
drop policy if exists customers_delete on public.customers;
create policy customers_select
on public.customers
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'customers.read')
    or public.has_permission(clinic_id, 'customers.write')
  )
);
create policy customers_insert
on public.customers
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'customers.write')
);
create policy customers_update
on public.customers
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'customers.write')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'customers.write')
);
create policy customers_delete
on public.customers
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'customers.write')
);

alter table public.pets enable row level security;
drop policy if exists pets_select on public.pets;
drop policy if exists pets_insert on public.pets;
drop policy if exists pets_update on public.pets;
drop policy if exists pets_delete on public.pets;
create policy pets_select
on public.pets
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'pets.read')
    or public.has_permission(clinic_id, 'pets.write')
  )
);
create policy pets_insert
on public.pets
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'pets.write')
);
create policy pets_update
on public.pets
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'pets.write')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'pets.write')
);
create policy pets_delete
on public.pets
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'pets.write')
);

alter table public.catalog_items enable row level security;
drop policy if exists catalog_items_select on public.catalog_items;
drop policy if exists catalog_items_insert on public.catalog_items;
drop policy if exists catalog_items_update on public.catalog_items;
drop policy if exists catalog_items_delete on public.catalog_items;
create policy catalog_items_select
on public.catalog_items
for select
using (public.is_active_member(clinic_id));
create policy catalog_items_insert
on public.catalog_items
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'catalog.manage')
);
create policy catalog_items_update
on public.catalog_items
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'catalog.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'catalog.manage')
);
create policy catalog_items_delete
on public.catalog_items
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'catalog.manage')
);

alter table public.stock_movements enable row level security;
drop policy if exists stock_movements_select on public.stock_movements;
drop policy if exists stock_movements_insert on public.stock_movements;
drop policy if exists stock_movements_update on public.stock_movements;
drop policy if exists stock_movements_delete on public.stock_movements;
create policy stock_movements_select
on public.stock_movements
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'stock.read')
    or public.has_permission(clinic_id, 'stock.manage')
  )
);
create policy stock_movements_insert
on public.stock_movements
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'stock.manage')
);
create policy stock_movements_update
on public.stock_movements
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'stock.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'stock.manage')
);
create policy stock_movements_delete
on public.stock_movements
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'stock.manage')
);

alter table public.packages enable row level security;
drop policy if exists packages_select on public.packages;
drop policy if exists packages_insert on public.packages;
drop policy if exists packages_update on public.packages;
drop policy if exists packages_delete on public.packages;
create policy packages_select
on public.packages
for select
using (public.is_active_member(clinic_id));
create policy packages_insert
on public.packages
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);
create policy packages_update
on public.packages
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);
create policy packages_delete
on public.packages
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);

alter table public.package_items enable row level security;
drop policy if exists package_items_select on public.package_items;
drop policy if exists package_items_insert on public.package_items;
drop policy if exists package_items_update on public.package_items;
drop policy if exists package_items_delete on public.package_items;
create policy package_items_select
on public.package_items
for select
using (public.is_active_member(clinic_id));
create policy package_items_insert
on public.package_items
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);
create policy package_items_update
on public.package_items
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);
create policy package_items_delete
on public.package_items
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);

alter table public.customer_packages enable row level security;
drop policy if exists customer_packages_select on public.customer_packages;
drop policy if exists customer_packages_insert on public.customer_packages;
drop policy if exists customer_packages_update on public.customer_packages;
drop policy if exists customer_packages_delete on public.customer_packages;
create policy customer_packages_select
on public.customer_packages
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'customers.read')
    or public.has_permission(clinic_id, 'customers.write')
    or public.has_permission(clinic_id, 'packages.manage')
  )
);
create policy customer_packages_insert
on public.customer_packages
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);
create policy customer_packages_update
on public.customer_packages
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);
create policy customer_packages_delete
on public.customer_packages
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'packages.manage')
);

alter table public.appointments enable row level security;
drop policy if exists appointments_select on public.appointments;
drop policy if exists appointments_insert on public.appointments;
drop policy if exists appointments_update on public.appointments;
drop policy if exists appointments_delete on public.appointments;
create policy appointments_select
on public.appointments
for select
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'agenda.read')
);
create policy appointments_insert
on public.appointments
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'agenda.write')
);
create policy appointments_update
on public.appointments
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'agenda.write')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'agenda.write')
);
create policy appointments_delete
on public.appointments
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'agenda.write')
);

alter table public.appointment_status_history enable row level security;
drop policy if exists appointment_status_history_select on public.appointment_status_history;
drop policy if exists appointment_status_history_insert on public.appointment_status_history;
create policy appointment_status_history_select
on public.appointment_status_history
for select
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'agenda.read')
);
create policy appointment_status_history_insert
on public.appointment_status_history
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'agenda.write')
);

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

alter table public.quotes enable row level security;
drop policy if exists quotes_select on public.quotes;
drop policy if exists quotes_insert on public.quotes;
drop policy if exists quotes_update on public.quotes;
drop policy if exists quotes_delete on public.quotes;
create policy quotes_select
on public.quotes
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'quotes.read')
    or public.has_permission(clinic_id, 'quotes.write')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
);
create policy quotes_insert
on public.quotes
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'quotes.write')
);
create policy quotes_update
on public.quotes
for update
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'quotes.write')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
)
with check (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'quotes.write')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
);
create policy quotes_delete
on public.quotes
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'quotes.write')
);

alter table public.quote_items enable row level security;
drop policy if exists quote_items_select on public.quote_items;
drop policy if exists quote_items_insert on public.quote_items;
drop policy if exists quote_items_update on public.quote_items;
drop policy if exists quote_items_delete on public.quote_items;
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
create policy quote_items_insert
on public.quote_items
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'quotes.write')
);
create policy quote_items_update
on public.quote_items
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'quotes.write')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'quotes.write')
);
create policy quote_items_delete
on public.quote_items
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'quotes.write')
);

alter table public.quote_shares enable row level security;
drop policy if exists quote_shares_select on public.quote_shares;
drop policy if exists quote_shares_insert on public.quote_shares;
drop policy if exists quote_shares_update on public.quote_shares;
drop policy if exists quote_shares_delete on public.quote_shares;
create policy quote_shares_select
on public.quote_shares
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'quotes.read')
    or public.has_permission(clinic_id, 'quotes.write')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
);
create policy quote_shares_insert
on public.quote_shares
for insert
with check (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'quotes.write')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
);
create policy quote_shares_update
on public.quote_shares
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'quotes.write')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'quotes.write')
);
create policy quote_shares_delete
on public.quote_shares
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'quotes.write')
);

alter table public.vaccinations enable row level security;
drop policy if exists vaccinations_select on public.vaccinations;
drop policy if exists vaccinations_insert on public.vaccinations;
drop policy if exists vaccinations_update on public.vaccinations;
drop policy if exists vaccinations_delete on public.vaccinations;
create policy vaccinations_select
on public.vaccinations
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'vaccines.read')
    or public.has_permission(clinic_id, 'vaccines.write')
  )
);
create policy vaccinations_insert
on public.vaccinations
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'vaccines.write')
);
create policy vaccinations_update
on public.vaccinations
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'vaccines.write')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'vaccines.write')
);
create policy vaccinations_delete
on public.vaccinations
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'vaccines.write')
);

alter table public.exam_orders enable row level security;
drop policy if exists exam_orders_select on public.exam_orders;
drop policy if exists exam_orders_insert on public.exam_orders;
drop policy if exists exam_orders_update on public.exam_orders;
drop policy if exists exam_orders_delete on public.exam_orders;
create policy exam_orders_select
on public.exam_orders
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'exams.read')
    or public.has_permission(clinic_id, 'exams.write')
  )
);
create policy exam_orders_insert
on public.exam_orders
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'exams.write')
);
create policy exam_orders_update
on public.exam_orders
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'exams.write')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'exams.write')
);
create policy exam_orders_delete
on public.exam_orders
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'exams.write')
);

alter table public.loyalty_rules enable row level security;
drop policy if exists loyalty_rules_select on public.loyalty_rules;
drop policy if exists loyalty_rules_insert on public.loyalty_rules;
drop policy if exists loyalty_rules_update on public.loyalty_rules;
drop policy if exists loyalty_rules_delete on public.loyalty_rules;
create policy loyalty_rules_select
on public.loyalty_rules
for select
using (public.is_active_member(clinic_id));
create policy loyalty_rules_insert
on public.loyalty_rules
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'loyalty.manage')
);
create policy loyalty_rules_update
on public.loyalty_rules
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'loyalty.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'loyalty.manage')
);
create policy loyalty_rules_delete
on public.loyalty_rules
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'loyalty.manage')
);

alter table public.loyalty_accounts enable row level security;
drop policy if exists loyalty_accounts_select on public.loyalty_accounts;
drop policy if exists loyalty_accounts_insert on public.loyalty_accounts;
drop policy if exists loyalty_accounts_update on public.loyalty_accounts;
drop policy if exists loyalty_accounts_delete on public.loyalty_accounts;
create policy loyalty_accounts_select
on public.loyalty_accounts
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'loyalty.use')
    or public.has_permission(clinic_id, 'loyalty.manage')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
);
create policy loyalty_accounts_insert
on public.loyalty_accounts
for insert
with check (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'loyalty.use')
    or public.has_permission(clinic_id, 'loyalty.manage')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
);
create policy loyalty_accounts_update
on public.loyalty_accounts
for update
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'loyalty.use')
    or public.has_permission(clinic_id, 'loyalty.manage')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
)
with check (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'loyalty.use')
    or public.has_permission(clinic_id, 'loyalty.manage')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
);
create policy loyalty_accounts_delete
on public.loyalty_accounts
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'loyalty.manage')
);

alter table public.loyalty_ledger enable row level security;
drop policy if exists loyalty_ledger_select on public.loyalty_ledger;
drop policy if exists loyalty_ledger_insert on public.loyalty_ledger;
create policy loyalty_ledger_select
on public.loyalty_ledger
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'loyalty.use')
    or public.has_permission(clinic_id, 'loyalty.manage')
    or public.has_permission(clinic_id, 'quotes.convert')
    or public.has_permission(clinic_id, 'reports.read')
  )
);
create policy loyalty_ledger_insert
on public.loyalty_ledger
for insert
with check (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'loyalty.use')
    or public.has_permission(clinic_id, 'loyalty.manage')
    or public.has_permission(clinic_id, 'quotes.convert')
  )
);

alter table public.loyalty_rewards enable row level security;
drop policy if exists loyalty_rewards_select on public.loyalty_rewards;
drop policy if exists loyalty_rewards_insert on public.loyalty_rewards;
drop policy if exists loyalty_rewards_update on public.loyalty_rewards;
drop policy if exists loyalty_rewards_delete on public.loyalty_rewards;
create policy loyalty_rewards_select
on public.loyalty_rewards
for select
using (public.is_active_member(clinic_id));
create policy loyalty_rewards_insert
on public.loyalty_rewards
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'loyalty.manage')
);
create policy loyalty_rewards_update
on public.loyalty_rewards
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'loyalty.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'loyalty.manage')
);
create policy loyalty_rewards_delete
on public.loyalty_rewards
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'loyalty.manage')
);

alter table public.loyalty_redemptions enable row level security;
drop policy if exists loyalty_redemptions_select on public.loyalty_redemptions;
drop policy if exists loyalty_redemptions_insert on public.loyalty_redemptions;
drop policy if exists loyalty_redemptions_update on public.loyalty_redemptions;
drop policy if exists loyalty_redemptions_delete on public.loyalty_redemptions;
create policy loyalty_redemptions_select
on public.loyalty_redemptions
for select
using (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'loyalty.use')
    or public.has_permission(clinic_id, 'loyalty.manage')
    or public.has_permission(clinic_id, 'quotes.read')
  )
);
create policy loyalty_redemptions_insert
on public.loyalty_redemptions
for insert
with check (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'loyalty.use')
    or public.has_permission(clinic_id, 'loyalty.manage')
  )
);
create policy loyalty_redemptions_update
on public.loyalty_redemptions
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'loyalty.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'loyalty.manage')
);
create policy loyalty_redemptions_delete
on public.loyalty_redemptions
for delete
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'loyalty.manage')
);

alter table public.audit_events enable row level security;
drop policy if exists audit_events_select on public.audit_events;
drop policy if exists audit_events_insert on public.audit_events;
create policy audit_events_select
on public.audit_events
for select
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'audit.read')
);
create policy audit_events_insert
on public.audit_events
for insert
with check (public.is_active_member(clinic_id));

commit;

alter table public.notification_templates enable row level security;
alter table public.notification_jobs enable row level security;
alter table public.notification_deliveries enable row level security;

drop policy if exists notification_templates_select on public.notification_templates;
drop policy if exists notification_templates_manage on public.notification_templates;
drop policy if exists notification_jobs_select on public.notification_jobs;
drop policy if exists notification_jobs_insert on public.notification_jobs;
drop policy if exists notification_jobs_update on public.notification_jobs;
drop policy if exists notification_deliveries_select on public.notification_deliveries;
drop policy if exists notification_deliveries_insert on public.notification_deliveries;

create policy notification_templates_select
on public.notification_templates
for select
using (public.is_active_member(clinic_id));

create policy notification_templates_manage
on public.notification_templates
for all
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'clinic.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'clinic.manage')
);

create policy notification_jobs_select
on public.notification_jobs
for select
using (public.is_active_member(clinic_id));

create policy notification_jobs_insert
on public.notification_jobs
for insert
with check (
  public.is_active_member(clinic_id)
  and (
    public.has_permission(clinic_id, 'clinic.manage')
    or public.has_permission(clinic_id, 'quotes.write')
    or public.has_permission(clinic_id, 'quotes.convert')
    or public.has_permission(clinic_id, 'agenda.write')
  )
);

create policy notification_jobs_update
on public.notification_jobs
for update
using (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'clinic.manage')
)
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'clinic.manage')
);

create policy notification_deliveries_select
on public.notification_deliveries
for select
using (public.is_active_member(clinic_id));

create policy notification_deliveries_insert
on public.notification_deliveries
for insert
with check (
  public.is_active_member(clinic_id)
  and public.has_permission(clinic_id, 'clinic.manage')
);
