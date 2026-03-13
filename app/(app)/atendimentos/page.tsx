import { requireAppPageContext } from "@/lib/app-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AtendimentosPanel } from "./atendimentos-panel";

type AppointmentStatus = "scheduled" | "in_progress" | "completed" | "cancelled";
type AppointmentType = "consultation" | "vaccine" | "exam" | "surgery" | "grooming";
type SupabaseRelation<T> = T | T[] | null;

interface AppointmentRow {
  id: string;
  customer_id: string;
  pet_id: string;
  professional_id: string | null;
  appointment_type: AppointmentType;
  scheduled_start: string;
  scheduled_end: string;
  status: AppointmentStatus;
  cancellation_reason: string | null;
  notes: string | null;
  customer_package_id: string | null;
  financial_quote_id: string | null;
  follow_up_of_appointment_id: string | null;
  created_at: string;
  customers: SupabaseRelation<{ full_name: string }>;
  pets: SupabaseRelation<{ name: string }>;
}

const APPOINTMENTS_SELECT =
  "id, customer_id, pet_id, professional_id, appointment_type, scheduled_start, scheduled_end, status, cancellation_reason, notes, customer_package_id, financial_quote_id, follow_up_of_appointment_id, created_at, customers(full_name), pets!appointments_pet_clinic_fk(name)";

export default async function AtendimentosPage() {
  const context = await requireAppPageContext(["agenda.read", "agenda.write"]);
  const supabase = createSupabaseServerClient();
  const clinicId = context.activeMembership.clinicId;

  const appointmentsResult = await supabase
    .from("appointments")
    .select(APPOINTMENTS_SELECT)
    .eq("clinic_id", clinicId)
    .order("scheduled_start", { ascending: false })
    .limit(700);

  return (
    <AtendimentosPanel
      clinicId={clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canWriteAgenda={context.hasPermission("agenda.write")}
      canReadCustomers={context.hasPermission("customers.read")}
      canReadPets={context.hasPermission("pets.read")}
      initialAppointments={appointmentsResult.error ? [] : ((appointmentsResult.data ?? []) as AppointmentRow[])}
      initialErrorMessage={
        appointmentsResult.error ? "Não foi possível carregar os dados iniciais de atendimentos." : null
      }
    />
  );
}
