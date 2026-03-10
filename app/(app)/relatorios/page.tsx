import { requireAppPageContext } from "@/lib/app-context";
import { RelatoriosPanel } from "./relatorios-panel";

export default async function RelatoriosPage() {
  const context = await requireAppPageContext(["reports.read"]);

  return (
    <RelatoriosPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      canReadAgenda={context.hasAnyPermission(["agenda.read", "agenda.write"])}
      canReadQuotes={context.hasAnyPermission(["quotes.read", "quotes.write", "quotes.convert"])}
      canReadStock={context.hasAnyPermission(["stock.read", "stock.manage"])}
      canReadAudit={context.hasPermission("audit.read")}
    />
  );
}