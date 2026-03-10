import { notFound } from "next/navigation";
import { requireAppPageContext } from "@/lib/app-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ClienteProfilePanel } from "./cliente-profile-panel";

interface CustomerRow {
  id: string;
  full_name: string;
}

interface ClienteProfilePageProps {
  params: {
    customerId: string;
  };
}

export default async function ClienteProfilePage({ params }: ClienteProfilePageProps) {
  const context = await requireAppPageContext(["customers.read", "customers.write"]);
  const supabase = createSupabaseServerClient();

  const { data: customerData } = await supabase
    .from("customers")
    .select("id, full_name")
    .eq("clinic_id", context.activeMembership.clinicId)
    .eq("id", params.customerId)
    .maybeSingle();

  const customer = customerData as CustomerRow | null;

  if (!customer?.id) {
    notFound();
  }

  return (
    <ClienteProfilePanel
      clinicId={context.activeMembership.clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      customerId={params.customerId}
      initialCustomerName={customer.full_name}
      canWriteCustomers={context.hasPermission("customers.write")}
      canReadPets={context.hasAnyPermission(["pets.read", "pets.write"])}
      canWritePets={context.hasPermission("pets.write")}
      canManagePackages={context.hasPermission("packages.manage")}
      canReadLoyalty={context.hasAnyPermission([
        "loyalty.use",
        "loyalty.manage",
        "reports.read",
        "quotes.convert"
      ])}
      canManageLoyalty={context.hasPermission("loyalty.manage")}
    />
  );
}
