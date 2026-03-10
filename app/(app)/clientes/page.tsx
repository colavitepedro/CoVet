import { requireAppPageContext } from "@/lib/app-context";
import { ClientesPanel } from "./clientes-panel";

export default async function ClientesPage() {
  const context = await requireAppPageContext(["customers.read", "customers.write"]);

  return (
    <ClientesPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canManageLoyalty={context.hasPermission("loyalty.manage")}
      canWriteCustomers={context.hasPermission("customers.write")}
    />
  );
}
