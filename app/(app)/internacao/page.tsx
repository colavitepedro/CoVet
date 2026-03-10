import { requireAppPageContext } from "@/lib/app-context";
import { InternacaoPanel } from "./internacao-panel";

export default async function InternacaoPage() {
  const context = await requireAppPageContext(["agenda.read", "agenda.write"]);

  return (
    <InternacaoPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canWriteAgenda={context.hasPermission("agenda.write")}
    />
  );
}