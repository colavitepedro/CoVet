import { requireAppPageContext } from "@/lib/app-context";
import { AtendimentosPanel } from "./atendimentos-panel";

export default async function AtendimentosPage() {
  const context = await requireAppPageContext(["agenda.read", "agenda.write"]);

  return (
    <AtendimentosPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canWriteAgenda={context.hasPermission("agenda.write")}
      canReadCustomers={context.hasPermission("customers.read")}
      canReadPets={context.hasPermission("pets.read")}
    />
  );
}