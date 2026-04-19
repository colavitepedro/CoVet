import { NextResponse } from "next/server";
import {
  createSupabaseMobileClient,
  getMobileAppContext,
  resolveRequestedClinicId
} from "@/lib/mobile-app-context";

export const runtime = "nodejs";

function isoDate(value: string | null, fallback: Date) {
  if (!value) {
    return fallback.toISOString().slice(0, 10);
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const context = await getMobileAppContext(request, {
    clinicId: resolveRequestedClinicId(request)
  });

  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const canReadAgenda = context.hasAnyPermission(["agenda.read", "agenda.write"]);
  const canReadQuotes = context.hasAnyPermission(["quotes.read", "quotes.write", "quotes.convert"]);
  const canReadStock = context.hasAnyPermission(["stock.read", "stock.manage"]);
  const canReadAudit = context.hasPermission("audit.read");
  const canReadAny = canReadAgenda || canReadQuotes || canReadStock || canReadAudit || context.hasPermission("reports.read");

  if (!canReadAny) {
    return NextResponse.json({ error: "Sem permissão para visualizar relatórios." }, { status: 403 });
  }

  const now = new Date();
  const defaultStart = new Date(now);
  defaultStart.setDate(now.getDate() - 29);
  const startDate = isoDate(url.searchParams.get("startDate"), defaultStart);
  const endDate = isoDate(url.searchParams.get("endDate"), now);
  const rangeStart = `${startDate}T00:00:00`;
  const rangeEnd = `${endDate}T23:59:59.999`;
  const clinicId = context.activeMembership.clinicId;
  const supabase = createSupabaseMobileClient(context.accessToken);

  const [appointmentsResult, quotesResult, stockResult, auditResult] = await Promise.all([
    canReadAgenda
      ? supabase
          .from("appointments")
          .select(
            "id, appointment_type, status, scheduled_start, scheduled_end, customers(full_name), pets!appointments_pet_clinic_fk(name)"
          )
          .eq("clinic_id", clinicId)
          .gte("scheduled_start", rangeStart)
          .lte("scheduled_start", rangeEnd)
          .order("scheduled_start", { ascending: false })
          .limit(750)
      : Promise.resolve({ data: [], error: null }),
    canReadQuotes
      ? supabase
          .from("quotes")
          .select("id, quote_number, title, status, total, created_at, converted_at, customers(full_name), pets!quotes_pet_clinic_fk(name)")
          .eq("clinic_id", clinicId)
          .gte("created_at", rangeStart)
          .lte("created_at", rangeEnd)
          .order("created_at", { ascending: false })
          .limit(750)
      : Promise.resolve({ data: [], error: null }),
    canReadStock
      ? supabase
          .from("stock_movements")
          .select("id, movement_type, quantity, unit_cost, reason, created_at, catalog_items(name, kind)")
          .eq("clinic_id", clinicId)
          .gte("created_at", rangeStart)
          .lte("created_at", rangeEnd)
          .order("created_at", { ascending: false })
          .limit(750)
      : Promise.resolve({ data: [], error: null }),
    canReadAudit
      ? supabase
          .from("audit_events")
          .select("id, event_type, entity_type, entity_id, actor_user_id, payload, created_at")
          .eq("clinic_id", clinicId)
          .gte("created_at", rangeStart)
          .lte("created_at", rangeEnd)
          .order("created_at", { ascending: false })
          .limit(750)
      : Promise.resolve({ data: [], error: null })
  ]);

  const error =
    appointmentsResult.error || quotesResult.error || stockResult.error || auditResult.error
      ? "Parte dos datasets não pôde ser carregada. Revise as permissões e tente atualizar."
      : null;

  return NextResponse.json({
    startDate,
    endDate,
    permissions: {
      agenda: canReadAgenda,
      quotes: canReadQuotes,
      stock: canReadStock,
      audit: canReadAudit
    },
    appointments: appointmentsResult.error ? [] : appointmentsResult.data ?? [],
    quotes: quotesResult.error ? [] : quotesResult.data ?? [],
    movements: stockResult.error ? [] : stockResult.data ?? [],
    auditEvents: auditResult.error ? [] : auditResult.data ?? [],
    error
  });
}
