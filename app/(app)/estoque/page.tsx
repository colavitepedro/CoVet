import { requireAppPageContext } from "@/lib/app-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { EstoquePanel } from "./estoque-panel";

type StockMovementType = "in" | "out" | "adjustment_plus" | "adjustment_minus";
type SupabaseRelation<T> = T | T[] | null;

interface CatalogItemRow {
  id: string;
  name: string;
  kind: "product" | "service";
  sku: string | null;
  current_stock: number | string;
  track_stock: boolean;
  unit: string;
  is_active: boolean;
}

interface MovementRelation {
  name: string | null;
  kind: string | null;
  unit: string | null;
}

interface StockMovementRow {
  id: string;
  movement_type: StockMovementType;
  quantity: number | string;
  unit_cost: number | string | null;
  reason: string | null;
  reference_type: string | null;
  created_at: string;
  catalog_items: SupabaseRelation<MovementRelation>;
}

export default async function EstoquePage() {
  const context = await requireAppPageContext(["stock.read", "stock.manage"]);
  const supabase = createSupabaseServerClient();
  const clinicId = context.activeMembership.clinicId;
  const [itemsResult, movementsResult] = await Promise.all([
    supabase
      .from("catalog_items")
      .select("id, name, kind, sku, current_stock, track_stock, unit, is_active")
      .eq("clinic_id", clinicId)
      .eq("track_stock", true)
      .order("name", { ascending: true }),
    supabase
      .from("stock_movements")
      .select(
        "id, movement_type, quantity, unit_cost, reason, reference_type, created_at, catalog_items(name, kind, unit)"
      )
      .eq("clinic_id", clinicId)
      .order("created_at", { ascending: false })
      .limit(150)
  ]);

  return (
    <EstoquePanel
      clinicId={clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canManageStock={context.hasPermission("stock.manage")}
      initialData={{
        items: itemsResult.error ? [] : ((itemsResult.data ?? []) as CatalogItemRow[]),
        movements: movementsResult.error ? [] : ((movementsResult.data ?? []) as StockMovementRow[]),
        errorMessage:
          itemsResult.error || movementsResult.error ? "Não foi possível carregar o estoque." : null
      }}
    />
  );
}
