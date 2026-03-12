import { requireAppPageContext } from "@/lib/app-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PetsPanel } from "./pets-panel";

interface CustomerRow {
  id: string;
  full_name: string;
  is_active: boolean;
}

interface PetRow {
  id: string;
  customer_id: string;
  name: string;
  species: string;
  breed: string | null;
  sex: string | null;
  birth_date: string | null;
  weight_kg: number | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  deleted_at: string | null;
}

export default async function PetsPage() {
  const context = await requireAppPageContext(["pets.read", "pets.write"]);
  const supabase = createSupabaseServerClient();
  const clinicId = context.activeMembership.clinicId;
  const canReadCustomers = context.hasPermission("customers.read");

  const [petsResult, customersResult] = await Promise.all([
    supabase
      .from("pets")
      .select(
        "id, customer_id, name, species, breed, sex, birth_date, weight_kg, notes, is_active, created_at, deleted_at"
      )
      .eq("clinic_id", clinicId)
      .order("created_at", { ascending: false })
      .limit(1000),
    canReadCustomers
      ? supabase
          .from("customers")
          .select("id, full_name, is_active")
          .eq("clinic_id", clinicId)
          .order("full_name", { ascending: true })
          .limit(1000)
      : Promise.resolve({ data: [] as CustomerRow[], error: null })
  ]);

  const initialErrorMessage = petsResult.error
    ? "Não foi possível carregar os pets."
    : customersResult.error
      ? "Pets carregados, mas não foi possível carregar a base de clientes."
      : null;

  return (
    <PetsPanel
      clinicId={clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canReadCustomers={canReadCustomers}
      canWritePets={context.hasPermission("pets.write")}
      initialData={{
        customers: customersResult.error ? [] : ((customersResult.data ?? []) as CustomerRow[]),
        pets: petsResult.error ? [] : ((petsResult.data ?? []) as PetRow[]),
        errorMessage: initialErrorMessage
      }}
    />
  );
}
