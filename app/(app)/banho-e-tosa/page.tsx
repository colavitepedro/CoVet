import { requireAppPageContext } from "@/lib/app-context";
import { AgendaPanel } from "../agenda/agenda-panel";

interface BanhoETosaPageProps {
  searchParams?: {
    data?: string;
    novo?: string;
    inicio?: string;
    fim?: string;
    customerId?: string;
    customerLabel?: string;
    petId?: string;
    petLabel?: string;
    type?: string;
    followUpOf?: string;
  };
}

export default async function BanhoETosaPage({ searchParams }: BanhoETosaPageProps) {
  const context = await requireAppPageContext(["agenda.read", "agenda.write"]);
  const initialDate = typeof searchParams?.data === "string" ? searchParams.data : null;
  const openCreateOnLoad = searchParams?.novo === "1";
  const initialStart = typeof searchParams?.inicio === "string" ? searchParams.inicio : null;
  const initialEnd = typeof searchParams?.fim === "string" ? searchParams.fim : null;
  const initialCustomerId =
    typeof searchParams?.customerId === "string" ? searchParams.customerId : null;
  const initialCustomerLabel =
    typeof searchParams?.customerLabel === "string" ? searchParams.customerLabel : null;
  const initialPetId = typeof searchParams?.petId === "string" ? searchParams.petId : null;
  const initialPetLabel =
    typeof searchParams?.petLabel === "string" ? searchParams.petLabel : null;
  const initialAppointmentType =
    searchParams?.type === "consultation" ||
    searchParams?.type === "vaccine" ||
    searchParams?.type === "exam" ||
    searchParams?.type === "surgery" ||
    searchParams?.type === "grooming"
      ? searchParams.type
      : null;
  const initialFollowUpOfAppointmentId =
    typeof searchParams?.followUpOf === "string" ? searchParams.followUpOf : null;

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
      initialCustomerId={initialCustomerId}
      initialCustomerLabel={initialCustomerLabel}
      initialPetId={initialPetId}
      initialPetLabel={initialPetLabel}
      initialAppointmentType={initialAppointmentType}
      initialFollowUpOfAppointmentId={initialFollowUpOfAppointmentId}
    />
  );
}
