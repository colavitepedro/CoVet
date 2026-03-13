import { notFound } from "next/navigation";
import { requireAppPageContext } from "@/lib/app-context";
import type { CustomerPackageBalanceRow } from "@/lib/package-balances";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ClienteProfilePanel } from "./cliente-profile-panel";

type SupabaseRelation<T> = T | T[] | null;
type CustomerPackageStatus = "active" | "paused" | "completed" | "cancelled";
type LoyaltyEntryType = "earn" | "redeem" | "expire" | "adjust";

interface CustomerProfileRow {
  id: string;
  full_name: string;
  document: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  loyalty_rule_id: string | null;
  is_active: boolean;
  created_at: string;
}

interface LoyaltyRuleRow {
  id: string;
  name: string;
  is_active: boolean;
  is_default: boolean;
  points_factor: number | string;
  redeem_percent_cap: number | string;
  redeem_value_per_point: number | string;
  expiration_days: number;
}

interface PetRow {
  id: string;
  name: string;
  species: string;
  birth_date: string | null;
  weight_kg: number | string | null;
  is_active: boolean;
}

interface PackageCatalogRow {
  id: string;
  name: string;
  code: string | null;
  validity_days: number | null;
}

interface CustomerPackageRow {
  id: string;
  package_id: string;
  pet_id: string | null;
  status: CustomerPackageStatus;
  assigned_at: string;
  start_date: string;
  expires_at: string | null;
  notes: string | null;
  packages: SupabaseRelation<{ name: string; code: string | null; total_price: number | string | null }>;
  pets: SupabaseRelation<{ name: string }>;
}

interface LoyaltyAccountRow {
  id: string;
  points_balance: number;
  lifetime_earned: number;
  lifetime_redeemed: number;
}

interface LoyaltyEntryRow {
  id: string;
  entry_type: LoyaltyEntryType;
  points_delta: number;
  reason: string | null;
  created_at: string;
}

interface ClienteProfilePageProps {
  params: {
    customerId: string;
  };
}

export default async function ClienteProfilePage({ params }: ClienteProfilePageProps) {
  const context = await requireAppPageContext(["customers.read", "customers.write"]);
  const supabase = createSupabaseServerClient();
  const clinicId = context.activeMembership.clinicId;
  const canReadPets = context.hasAnyPermission(["pets.read", "pets.write"]);
  const canWritePets = context.hasPermission("pets.write");
  const canManagePackages = context.hasPermission("packages.manage");
  const canReadLoyalty = context.hasAnyPermission([
    "loyalty.use",
    "loyalty.manage",
    "reports.read",
    "quotes.convert"
  ]);
  const canManageLoyalty = context.hasPermission("loyalty.manage");

  const customerResult = await supabase
    .from("customers")
    .select("id, full_name, document, email, phone, notes, loyalty_rule_id, is_active, created_at")
    .eq("clinic_id", clinicId)
    .eq("id", params.customerId)
    .maybeSingle();

  const customer = customerResult.data as CustomerProfileRow | null;

  if (!customer?.id) {
    notFound();
  }

  const petsPromise =
    canReadPets || canWritePets
      ? supabase
          .from("pets")
          .select("id, name, species, birth_date, weight_kg, is_active")
          .eq("clinic_id", clinicId)
          .eq("customer_id", params.customerId)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as PetRow[], error: null });

  const packageCatalogPromise = supabase
    .from("packages")
    .select("id, name, code, validity_days")
    .eq("clinic_id", clinicId)
    .eq("is_active", true)
    .order("name", { ascending: true });

  const customerPackagesPromise = supabase
    .from("customer_packages")
    .select(
      "id, package_id, pet_id, status, assigned_at, start_date, expires_at, notes, packages(name, code, total_price), pets!customer_packages_pet_clinic_fk(name)"
    )
    .eq("clinic_id", clinicId)
    .eq("customer_id", params.customerId)
    .order("assigned_at", { ascending: false });

  const packageBalancesPromise = supabase.rpc("list_customer_package_balances", {
    p_clinic_id: clinicId,
    p_customer_id: params.customerId,
    p_pet_id: null
  });

  const loyaltyAccountPromise = canReadLoyalty
    ? supabase
        .from("loyalty_accounts")
        .select("id, points_balance, lifetime_earned, lifetime_redeemed")
        .eq("clinic_id", clinicId)
        .eq("customer_id", params.customerId)
        .maybeSingle()
    : Promise.resolve({ data: null as LoyaltyAccountRow | null, error: null });

  const loyaltyRulesPromise =
    canReadLoyalty || canManageLoyalty
      ? supabase
          .from("loyalty_rules")
          .select(
            "id, name, is_active, is_default, points_factor, redeem_percent_cap, redeem_value_per_point, expiration_days"
          )
          .eq("clinic_id", clinicId)
          .order("is_default", { ascending: false })
          .order("name", { ascending: true })
      : Promise.resolve({ data: [] as LoyaltyRuleRow[], error: null });

  const [
    petsResult,
    packageCatalogResult,
    customerPackagesResult,
    packageBalancesResult,
    loyaltyAccountResult,
    loyaltyRulesResult
  ] = await Promise.all([
    petsPromise,
    packageCatalogPromise,
    customerPackagesPromise,
    packageBalancesPromise,
    loyaltyAccountPromise,
    loyaltyRulesPromise
  ]);

  const loyaltyAccount = (loyaltyAccountResult.data ?? null) as LoyaltyAccountRow | null;
  const loyaltyEntriesResult =
    canReadLoyalty && loyaltyAccount?.id
      ? await supabase
          .from("loyalty_ledger")
          .select("id, entry_type, points_delta, reason, created_at")
          .eq("clinic_id", clinicId)
          .eq("loyalty_account_id", loyaltyAccount.id)
          .order("created_at", { ascending: false })
          .limit(10)
      : { data: [] as LoyaltyEntryRow[], error: null };

  return (
    <ClienteProfilePanel
      clinicId={clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      customerId={params.customerId}
      initialCustomerName={customer.full_name}
      canWriteCustomers={context.hasPermission("customers.write")}
      canReadPets={canReadPets}
      canWritePets={canWritePets}
      canManagePackages={canManagePackages}
      canReadLoyalty={canReadLoyalty}
      canManageLoyalty={canManageLoyalty}
      initialData={{
        customer,
        pets: petsResult.error ? [] : ((petsResult.data ?? []) as PetRow[]),
        packageCatalog: packageCatalogResult.error
          ? []
          : ((packageCatalogResult.data ?? []) as PackageCatalogRow[]),
        customerPackages: customerPackagesResult.error
          ? []
          : ((customerPackagesResult.data ?? []) as CustomerPackageRow[]),
        packageBalances: packageBalancesResult.error
          ? []
          : ((packageBalancesResult.data ?? []) as CustomerPackageBalanceRow[]),
        loyaltyRules: loyaltyRulesResult.error
          ? []
          : ((loyaltyRulesResult.data ?? []) as LoyaltyRuleRow[]),
        loyaltyAccount,
        loyaltyEntries: loyaltyEntriesResult.error
          ? []
          : ((loyaltyEntriesResult.data ?? []) as LoyaltyEntryRow[]),
        initialErrorMessage:
          petsResult.error ||
          packageCatalogResult.error ||
          customerPackagesResult.error ||
          packageBalancesResult.error ||
          loyaltyAccountResult.error ||
          loyaltyRulesResult.error ||
          loyaltyEntriesResult.error
            ? "Parte dos dados do cliente não pôde ser carregada inicialmente."
            : null
      }}
    />
  );
}
