import { requireAppPageContext } from "@/lib/app-context";
import { IndicadoresPanel } from "./indicadores-panel";

export default async function IndicadoresPage() {
  const context = await requireAppPageContext(["reports.read"]);

  return (
    <IndicadoresPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      canReadAgenda={context.hasAnyPermission(["agenda.read", "agenda.write"])}
      canReadQuotes={context.hasAnyPermission(["quotes.read", "quotes.write", "quotes.convert"])}
      canReadVaccines={context.hasAnyPermission(["vaccines.read", "vaccines.write"])}
      canReadExams={context.hasAnyPermission(["exams.read", "exams.write"])}
      canReadCustomers={context.hasAnyPermission(["customers.read", "customers.write"])}
    />
  );
}