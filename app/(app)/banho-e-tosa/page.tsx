import { requireAppPageContext } from "@/lib/app-context";
import { AgendaPanel } from "../agenda/agenda-panel";

interface BanhoETosaPageProps {
  searchParams?: {
    data?: string;
    novo?: string;
    inicio?: string;
    fim?: string;
  };
}

export default async function BanhoETosaPage({ searchParams }: BanhoETosaPageProps) {
  const context = await requireAppPageContext(["agenda.read", "agenda.write"]);
  const initialDate = typeof searchParams?.data === "string" ? searchParams.data : null;
  const openCreateOnLoad = searchParams?.novo === "1";
  const initialStart = typeof searchParams?.inicio === "string" ? searchParams.inicio : null;
  const initialEnd = typeof searchParams?.fim === "string" ? searchParams.fim : null;

  return (
    <AgendaPanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canWriteAgenda={context.hasPermission("agenda.write")}
      canWriteQuotes={context.hasPermission("quotes.write")}
      canReadCustomers={context.hasPermission("customers.read")}
      canReadPets={context.hasPermission("pets.read")}
      moduleVariant="grooming"
      initialDate={initialDate}
      openCreateOnLoad={openCreateOnLoad}
      initialStart={initialStart}
      initialEnd={initialEnd}
    />
  );
}
