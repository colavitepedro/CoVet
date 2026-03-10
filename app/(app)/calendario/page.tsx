import { requireAppPageContext } from "@/lib/app-context";
import { CalendarioPanel } from "./calendario-panel";

export default async function CalendarioPage() {
  const context = await requireAppPageContext([
    "agenda.read",
    "agenda.write",
    "vaccines.read",
    "vaccines.write",
    "exams.read",
    "exams.write",
    "packages.manage"
  ]);

  return (
    <CalendarioPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      canWriteAgenda={context.hasPermission("agenda.write")}
      canReadAgenda={context.hasAnyPermission(["agenda.read", "agenda.write"])}
      canReadVaccines={context.hasAnyPermission(["vaccines.read", "vaccines.write"])}
      canReadExams={context.hasAnyPermission(["exams.read", "exams.write"])}
      canReadPackages={context.hasPermission("packages.manage")}
    />
  );
}
