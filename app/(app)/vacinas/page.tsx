import { requireAppPageContext } from "@/lib/app-context";
import { VacinasPanel } from "./vacinas-panel";

export default async function VacinasPage() {
  const context = await requireAppPageContext(["vaccines.read", "vaccines.write"]);

  return (
    <VacinasPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canWriteVaccines={context.hasPermission("vaccines.write")}
      canReadCustomers={context.hasPermission("customers.read")}
      canReadPets={context.hasPermission("pets.read")}
    />
  );
}