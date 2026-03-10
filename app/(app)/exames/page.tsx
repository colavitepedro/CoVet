import { requireAppPageContext } from "@/lib/app-context";
import { ExamesPanel } from "./exames-panel";

export default async function ExamesPage() {
  const context = await requireAppPageContext(["exams.read", "exams.write"]);

  return (
    <ExamesPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canWriteExams={context.hasPermission("exams.write")}
      canReadCustomers={context.hasPermission("customers.read")}
      canReadPets={context.hasPermission("pets.read")}
    />
  );
}