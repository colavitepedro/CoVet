import { requireAppPageContext } from "@/lib/app-context";
import { CatalogoPanel } from "./catalogo-panel";

export default async function CatalogoPage() {
  const context = await requireAppPageContext([
    "catalog.manage",
    "packages.manage",
    "loyalty.manage",
    "stock.read",
    "stock.manage"
  ]);

  return (
    <CatalogoPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canAdjustLoyalty={context.activeMembership.roleCode === "ADMIN"}
      canManageCatalog={context.hasPermission("catalog.manage")}
      canManagePackages={context.hasPermission("packages.manage")}
      canManageLoyalty={context.hasPermission("loyalty.manage")}
      canManageStock={context.hasPermission("stock.manage")}
      canReadStock={context.hasAnyPermission(["stock.read", "stock.manage"])}
    />
  );
}
