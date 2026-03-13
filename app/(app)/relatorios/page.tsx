import {
  listClinicUserDirectory,
  type ClinicUserDirectoryEntry
} from "@/lib/clinic-users";
import { requireAppPageContext } from "@/lib/app-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { RelatoriosPanel } from "./relatorios-panel";

type SupabaseRelation<T> = T | T[] | null;
type AppointmentStatus = "scheduled" | "in_progress" | "completed" | "cancelled";
type AppointmentType = "consultation" | "vaccine" | "exam" | "surgery" | "grooming";
type QuoteStatus = "draft" | "sent" | "approved" | "rejected" | "converted";
type MovementType = "in" | "out" | "adjustment_plus" | "adjustment_minus";

interface AppointmentReportRow {
  id: string;
  appointment_type: AppointmentType;
  status: AppointmentStatus;
  scheduled_start: string;
  scheduled_end: string;
  professional_id: string | null;
  customers: SupabaseRelation<{ full_name: string }>;
  pets: SupabaseRelation<{ name: string }>;
}

interface QuoteReportRow {
  id: string;
  quote_number: number | null;
  status: QuoteStatus;
  total: number | string | null;
  created_at: string;
  converted_at: string | null;
  customers: SupabaseRelation<{ full_name: string }>;
  pets: SupabaseRelation<{ name: string }>;
}

interface StockReportRow {
  id: string;
  movement_type: MovementType;
  quantity: number | string;
  unit_cost: number | string | null;
  reason: string | null;
  created_at: string;
  catalog_items: SupabaseRelation<{ name: string; kind: "product" | "service" }>;
}

interface AuditEventRow {
  id: string;
  event_type: string;
  entity_type: string;
  entity_id: string | null;
  actor_user_id: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function daysAgoIsoDate(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

export default async function RelatoriosPage() {
  const context = await requireAppPageContext(["reports.read"]);
  const supabase = createSupabaseServerClient();
  const clinicId = context.activeMembership.clinicId;
  const canReadAgenda = context.hasAnyPermission(["agenda.read", "agenda.write"]);
  const canReadQuotes = context.hasAnyPermission(["quotes.read", "quotes.write", "quotes.convert"]);
  const canReadStock = context.hasAnyPermission(["stock.read", "stock.manage"]);
  const canReadAudit = context.hasPermission("audit.read");
  const initialStartDate = daysAgoIsoDate(29);
  const initialEndDate = todayIsoDate();
  const rangeStart = `${initialStartDate}T00:00:00`;
  const rangeEnd = `${initialEndDate}T23:59:59.999`;

  const appointmentsPromise = canReadAgenda
    ? supabase
        .from("appointments")
        .select(
          "id, appointment_type, status, scheduled_start, scheduled_end, professional_id, customers(full_name), pets!appointments_pet_clinic_fk(name)"
        )
        .eq("clinic_id", clinicId)
        .gte("scheduled_start", rangeStart)
        .lte("scheduled_start", rangeEnd)
        .order("scheduled_start", { ascending: false })
        .limit(2000)
    : Promise.resolve({ data: [] as AppointmentReportRow[], error: null });

  const quotesPromise = canReadQuotes
    ? supabase
        .from("quotes")
        .select(
          "id, quote_number, status, total, created_at, converted_at, customers(full_name), pets!quotes_pet_clinic_fk(name)"
        )
        .eq("clinic_id", clinicId)
        .gte("created_at", rangeStart)
        .lte("created_at", rangeEnd)
        .order("created_at", { ascending: false })
        .limit(2000)
    : Promise.resolve({ data: [] as QuoteReportRow[], error: null });

  const stockPromise = canReadStock
    ? supabase
        .from("stock_movements")
        .select("id, movement_type, quantity, unit_cost, reason, created_at, catalog_items(name, kind)")
        .eq("clinic_id", clinicId)
        .gte("created_at", rangeStart)
        .lte("created_at", rangeEnd)
        .order("created_at", { ascending: false })
        .limit(2000)
    : Promise.resolve({ data: [] as StockReportRow[], error: null });

  const auditPromise = canReadAudit
    ? supabase
        .from("audit_events")
        .select("id, event_type, entity_type, entity_id, actor_user_id, payload, created_at")
        .eq("clinic_id", clinicId)
        .gte("created_at", rangeStart)
        .lte("created_at", rangeEnd)
        .order("created_at", { ascending: false })
        .limit(2000)
    : Promise.resolve({ data: [] as AuditEventRow[], error: null });

  const clinicUsersPromise = canReadAudit
    ? listClinicUserDirectory(supabase, clinicId)
    : Promise.resolve([] as ClinicUserDirectoryEntry[]);

  const [appointmentsResult, quotesResult, stockResult, auditResult, clinicUsers] =
    await Promise.all([
      appointmentsPromise,
      quotesPromise,
      stockPromise,
      auditPromise,
      clinicUsersPromise
    ]);

  const initialErrorMessage =
    appointmentsResult.error || quotesResult.error || stockResult.error || auditResult.error
      ? "Parte dos datasets não pôde ser carregada. Revise as permissões e tente atualizar."
      : null;

  return (
    <RelatoriosPanel
      clinicId={clinicId}
      clinicName={context.activeMembership.clinicName}
      canReadAgenda={canReadAgenda}
      canReadQuotes={canReadQuotes}
      canReadStock={canReadStock}
      canReadAudit={canReadAudit}
      initialStartDate={initialStartDate}
      initialEndDate={initialEndDate}
      initialAppointments={appointmentsResult.error ? [] : ((appointmentsResult.data ?? []) as AppointmentReportRow[])}
      initialQuotes={quotesResult.error ? [] : ((quotesResult.data ?? []) as QuoteReportRow[])}
      initialMovements={stockResult.error ? [] : ((stockResult.data ?? []) as StockReportRow[])}
      initialAuditEvents={auditResult.error ? [] : ((auditResult.data ?? []) as AuditEventRow[])}
      initialClinicUsers={clinicUsers}
      initialErrorMessage={initialErrorMessage}
    />
  );
}
