import { requireAppPageContext } from "@/lib/app-context";
import { PetsPanel } from "./pets-panel";

export default async function PetsPage() {
  const context = await requireAppPageContext(["pets.read", "pets.write"]);

  return (
    <PetsPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canReadCustomers={context.hasPermission("customers.read")}
      canWritePets={context.hasPermission("pets.write")}
    />
  );
}