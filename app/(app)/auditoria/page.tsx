import { requireAppPageContext } from "@/lib/app-context";
import { AuditoriaPanel } from "./auditoria-panel";

export default async function AuditoriaPage() {
  const context = await requireAppPageContext(["audit.read"]);

  return (
    <AuditoriaPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
    />
  );
}
