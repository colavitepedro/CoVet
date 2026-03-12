import {
  type CatalogKind,
  type GroomingCatalogKind
} from "@/lib/catalog";
import { requireAppPageContext } from "@/lib/app-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CatalogoPanel } from "./catalogo-panel";

type RewardType = "discount" | "service" | "voucher";

interface CatalogItemRow {
  id: string;
  kind: CatalogKind;
  grooming_service_kind: GroomingCatalogKind | null;
  sku: string | null;
  name: string;
  sale_price: number | string | null;
  track_stock: boolean;
  current_stock: number | string | null;
  unit: string;
  is_active: boolean;
}

interface PackageRow {
  id: string;
  code: string | null;
  name: string;
  validity_days: number | null;
  fixed_points_bonus: number | null;
  total_price: number | string | null;
  is_active: boolean;
}

interface PackageItemRow {
  id: string;
  package_id: string;
  catalog_item_id: string;
  quantity: number | string;
  unit_price: number | string;
}

interface LoyaltyRuleRow {
  id: string;
  name: string;
  points_factor: number | string;
  package_multiplier: number | string;
  redeem_percent_cap: number | string;
  redeem_value_per_point: number | string;
  expiration_days: number;
  is_active: boolean;
  is_default: boolean;
}

interface LoyaltyRewardRow {
  id: string;
  name: string;
  reward_type: RewardType;
  points_cost: number;
  discount_value: number | string | null;
  is_active: boolean;
}

export default async function CatalogoPage() {
  const context = await requireAppPageContext([
    "catalog.manage",
    "packages.manage",
    "loyalty.manage",
    "stock.read",
    "stock.manage"
  ]);
  const supabase = createSupabaseServerClient();
  const clinicId = context.activeMembership.clinicId;

  const [catalogResult, packagesResult, packageItemsResult, loyaltyRulesResult, loyaltyRewardsResult] =
    await Promise.all([
      supabase
        .from("catalog_items")
        .select(
          "id, kind, grooming_service_kind, sku, name, sale_price, track_stock, current_stock, unit, is_active"
        )
        .eq("clinic_id", clinicId)
        .order("name", { ascending: true }),
      supabase
        .from("packages")
        .select("id, code, name, validity_days, fixed_points_bonus, total_price, is_active")
        .eq("clinic_id", clinicId)
        .order("name", { ascending: true }),
      supabase
        .from("package_items")
        .select("id, package_id, catalog_item_id, quantity, unit_price")
        .eq("clinic_id", clinicId)
        .order("created_at", { ascending: false }),
      supabase
        .from("loyalty_rules")
        .select(
          "id, name, points_factor, package_multiplier, redeem_percent_cap, redeem_value_per_point, expiration_days, is_active, is_default"
        )
        .eq("clinic_id", clinicId)
        .order("is_default", { ascending: false })
        .order("name", { ascending: true }),
      supabase
        .from("loyalty_rewards")
        .select("id, name, reward_type, points_cost, discount_value, is_active")
        .eq("clinic_id", clinicId)
        .order("name", { ascending: true })
    ]);

  const initialErrorMessage =
    catalogResult.error ||
    packagesResult.error ||
    packageItemsResult.error ||
    loyaltyRulesResult.error ||
    loyaltyRewardsResult.error
      ? "Não foi possível carregar dados do módulo."
      : null;

  return (
    <CatalogoPanel
      clinicId={clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canAdjustLoyalty={context.activeMembership.roleCode === "ADMIN"}
      canManageCatalog={context.hasPermission("catalog.manage")}
      canManagePackages={context.hasPermission("packages.manage")}
      canManageLoyalty={context.hasPermission("loyalty.manage")}
      canManageStock={context.hasPermission("stock.manage")}
      canReadStock={context.hasAnyPermission(["stock.read", "stock.manage"])}
      initialData={{
        catalogItems: catalogResult.error ? [] : ((catalogResult.data ?? []) as CatalogItemRow[]),
        packages: packagesResult.error ? [] : ((packagesResult.data ?? []) as PackageRow[]),
        packageItems: packageItemsResult.error
          ? []
          : ((packageItemsResult.data ?? []) as PackageItemRow[]),
        loyaltyRules: loyaltyRulesResult.error
          ? []
          : ((loyaltyRulesResult.data ?? []) as LoyaltyRuleRow[]),
        loyaltyRewards: loyaltyRewardsResult.error
          ? []
          : ((loyaltyRewardsResult.data ?? []) as LoyaltyRewardRow[]),
        errorMessage: initialErrorMessage
      }}
    />
  );
}
