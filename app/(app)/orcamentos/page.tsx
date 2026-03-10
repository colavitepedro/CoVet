import { requireAppPageContext } from "@/lib/app-context";
import { OrcamentosPanel } from "./orcamentos-panel";

interface OrcamentosPageProps {
  searchParams?: {
    quoteId?: string;
    mode?: string;
    tab?: string;
  };
}

export default async function OrcamentosPage({ searchParams }: OrcamentosPageProps) {
  const context = await requireAppPageContext(["quotes.read", "quotes.write", "quotes.convert"]);
  const initialQuoteId = typeof searchParams?.quoteId === "string" ? searchParams.quoteId : null;
  const initialPanelMode =
    searchParams?.mode === "edit" ? "edit" : searchParams?.mode === "view" ? "view" : null;
  const initialTab = searchParams?.tab === "criar" ? "criar" : "consultar";

  return (
    <OrcamentosPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      currentUserEmail={context.userEmail}
      currentUserName={context.userDisplayName}
      currentUserRoleName={context.activeMembership.roleName}
      canWriteQuotes={context.hasPermission("quotes.write")}
      canConvertQuotes={context.hasPermission("quotes.convert")}
      canUseLoyalty={context.hasAnyPermission(["loyalty.use", "loyalty.manage"])}
      initialQuoteId={initialQuoteId}
      initialPanelMode={initialPanelMode}
      initialTab={initialTab}
    />
  );
}
