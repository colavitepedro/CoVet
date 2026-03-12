import { requireAppPageContext } from "@/lib/app-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ExamesPanel } from "./exames-panel";

type ExamStatus = "requested" | "collected" | "processing" | "completed" | "cancelled";
type SupabaseRelation<T> = T | T[] | null;

interface ExamRow {
  id: string;
  customer_id: string;
  pet_id: string;
  exam_name: string;
  exam_category: string | null;
  laboratory_name: string | null;
  requested_date: string;
  collection_date: string | null;
  result_due_date: string | null;
  result_date: string | null;
  status: ExamStatus;
  result_summary: string | null;
  notes: string | null;
  customers: SupabaseRelation<{ full_name: string }>;
  pets: SupabaseRelation<{ name: string }>;
}

export default async function ExamesPage() {
  const context = await requireAppPageContext(["exams.read", "exams.write"]);
  const supabase = createSupabaseServerClient();
  const clinicId = context.activeMembership.clinicId;
  const examsResult = await supabase
    .from("exam_orders")
    .select(
      "id, customer_id, pet_id, exam_name, exam_category, laboratory_name, requested_date, collection_date, result_due_date, result_date, status, result_summary, notes, customers(full_name), pets!exam_orders_pet_clinic_fk(name)"
    )
    .eq("clinic_id", clinicId)
    .order("requested_date", { ascending: false })
    .limit(700);

  return (
    <ExamesPanel
      clinicId={clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canWriteExams={context.hasPermission("exams.write")}
      canReadCustomers={context.hasPermission("customers.read")}
      canReadPets={context.hasPermission("pets.read")}
      initialData={{
        exams: examsResult.error ? [] : ((examsResult.data ?? []) as ExamRow[]),
        errorMessage: examsResult.error ? "Não foi possível carregar os dados de exames." : null
      }}
    />
  );
}
