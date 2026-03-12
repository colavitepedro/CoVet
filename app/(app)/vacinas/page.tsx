import { requireAppPageContext } from "@/lib/app-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { VacinasPanel } from "./vacinas-panel";

type VaccinationStatus = "scheduled" | "completed" | "overdue" | "cancelled";
type SupabaseRelation<T> = T | T[] | null;

interface VaccinationRow {
  id: string;
  customer_id: string;
  pet_id: string;
  vaccine_name: string;
  dose: string | null;
  application_date: string | null;
  next_due_date: string | null;
  status: VaccinationStatus;
  batch_number: string | null;
  manufacturer: string | null;
  notes: string | null;
  customers: SupabaseRelation<{ full_name: string }>;
  pets: SupabaseRelation<{ name: string }>;
}

export default async function VacinasPage() {
  const context = await requireAppPageContext(["vaccines.read", "vaccines.write"]);
  const supabase = createSupabaseServerClient();
  const clinicId = context.activeMembership.clinicId;
  const vaccinationsResult = await supabase
    .from("vaccinations")
    .select(
      "id, customer_id, pet_id, vaccine_name, dose, application_date, next_due_date, status, batch_number, manufacturer, notes, customers(full_name), pets!vaccinations_pet_clinic_fk(name)"
    )
    .eq("clinic_id", clinicId)
    .order("created_at", { ascending: false })
    .limit(700);

  return (
    <VacinasPanel
      clinicId={clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canWriteVaccines={context.hasPermission("vaccines.write")}
      canReadCustomers={context.hasPermission("customers.read")}
      canReadPets={context.hasPermission("pets.read")}
      initialData={{
        vaccinations: vaccinationsResult.error
          ? []
          : ((vaccinationsResult.data ?? []) as VaccinationRow[]),
        errorMessage: vaccinationsResult.error
          ? "Não foi possível carregar os dados de vacinação."
          : null
      }}
    />
  );
}
