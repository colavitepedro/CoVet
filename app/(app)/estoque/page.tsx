import { requireAppPageContext } from "@/lib/app-context";
import { EstoquePanel } from "./estoque-panel";

export default async function EstoquePage() {
  const context = await requireAppPageContext(["stock.read", "stock.manage"]);

  return (
    <EstoquePanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canManageStock={context.hasPermission("stock.manage")}
    />
  );
}
