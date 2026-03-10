import { requireAppPageContext } from "@/lib/app-context";
import { CaixaPanel } from "./caixa-panel";

export default async function CaixaPage() {
  const context = await requireAppPageContext(["finance.read"]);

  return (
    <CaixaPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      canReadQuotes={context.hasAnyPermission(["quotes.read", "quotes.write", "quotes.convert"])}
    />
  );
}