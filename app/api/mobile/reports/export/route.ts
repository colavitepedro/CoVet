import { jsPDF } from "jspdf";
import { NextResponse } from "next/server";
import { getMobileAppContext, resolveRequestedClinicId } from "@/lib/mobile-app-context";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

type ReportKind = "agenda" | "comercial" | "estoque" | "auditoria";
type ReportFormat = "csv" | "pdf";
type SupabaseRelation<T> = T | T[] | null;

interface ExportReportBody {
  clinicId?: string;
  report?: ReportKind;
  format?: ReportFormat;
  startDate?: string;
  endDate?: string;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) {
    return null;
  }
  return Array.isArray(value) ? value[0] ?? null : value;
}

function text(value: unknown, fallback = "-") {
  if (value == null) {
    return fallback;
  }
  const normalized = String(value).trim();
  return normalized.length > 0 ? normalized : fallback;
}

function money(value: unknown) {
  const amount = typeof value === "number" ? value : Number(String(value ?? "0").replace(",", "."));
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number.isFinite(amount) ? amount : 0
  );
}

function dateLabel(value: unknown) {
  if (typeof value !== "string" || !value) {
    return "-";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("pt-BR");
}

function isoDate(value: unknown, fallback: Date) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : fallback.toISOString().slice(0, 10);
}

function escapeCsv(value: unknown) {
  const normalized = String(value ?? "");
  return /[",\n;]/.test(normalized) ? `"${normalized.replaceAll('"', '""')}"` : normalized;
}

function toCsv(headers: string[], rows: string[][]) {
  return [[...headers], ...rows].map((row) => row.map(escapeCsv).join(";")).join("\n");
}

function jsonPreview(value: unknown) {
  if (!value) {
    return "-";
  }
  const raw = typeof value === "string" ? value : JSON.stringify(value);
  return raw.length <= 160 ? raw : `${raw.slice(0, 157)}...`;
}

function buildPdf(title: string, subtitle: string, headers: string[], rows: string[][]) {
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape", compress: true });
  const margin = 36;
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = margin;

  doc.setProperties({ title, subject: subtitle, author: "CoVet" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(0, 92, 122);
  doc.text(title, margin, y);
  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(82, 94, 111);
  doc.text(subtitle, margin, y);
  y += 22;

  const colWidth = (pageWidth - margin * 2) / headers.length;
  doc.setFont("helvetica", "bold");
  doc.setTextColor(17, 24, 39);
  headers.forEach((header, index) => {
    doc.text(header, margin + colWidth * index, y, { maxWidth: colWidth - 8 });
  });
  y += 8;
  doc.setDrawColor(209, 213, 219);
  doc.line(margin, y, pageWidth - margin, y);
  y += 14;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(55, 65, 81);
  const visibleRows = rows.length > 0 ? rows : [["Nenhum registro encontrado"]];
  for (const row of visibleRows) {
    if (y > 540) {
      doc.addPage();
      y = margin;
    }
    row.forEach((cell, index) => {
      doc.text(cell, margin + colWidth * index, y, { maxWidth: colWidth - 8 });
    });
    y += 18;
  }

  return Buffer.from(doc.output("arraybuffer"));
}

async function loadReportRows(clinicId: string, report: ReportKind, startDate: string, endDate: string) {
  const admin = createSupabaseAdminClient();
  const rangeStart = `${startDate}T00:00:00`;
  const rangeEnd = `${endDate}T23:59:59.999`;

  switch (report) {
    case "agenda": {
      const result = await admin
        .from("appointments")
        .select(
          "id, appointment_type, status, scheduled_start, scheduled_end, customers(full_name), pets!appointments_pet_clinic_fk(name)"
        )
        .eq("clinic_id", clinicId)
        .gte("scheduled_start", rangeStart)
        .lte("scheduled_start", rangeEnd)
        .order("scheduled_start", { ascending: false })
        .limit(2000);
      if (result.error) throw result.error;
      return {
        title: "Relatório de Agenda",
        headers: ["Data", "Tipo", "Status", "Cliente", "Pet"],
        rows: ((result.data ?? []) as Record<string, unknown>[]).map((row) => [
          dateLabel(row.scheduled_start),
          text(row.appointment_type),
          text(row.status),
          text(firstRelationItem(row.customers as SupabaseRelation<{ full_name?: string }>)?.full_name),
          text(firstRelationItem(row.pets as SupabaseRelation<{ name?: string }>)?.name)
        ])
      };
    }
    case "comercial": {
      const result = await admin
        .from("quotes")
        .select("id, quote_number, title, status, total, created_at, converted_at, customers(full_name), pets!quotes_pet_clinic_fk(name)")
        .eq("clinic_id", clinicId)
        .gte("created_at", rangeStart)
        .lte("created_at", rangeEnd)
        .order("created_at", { ascending: false })
        .limit(2000);
      if (result.error) throw result.error;
      return {
        title: "Relatório Comercial",
        headers: ["Criado em", "Número", "Status", "Cliente", "Pet", "Total"],
        rows: ((result.data ?? []) as Record<string, unknown>[]).map((row) => [
          dateLabel(row.created_at),
          text(row.quote_number),
          text(row.status),
          text(firstRelationItem(row.customers as SupabaseRelation<{ full_name?: string }>)?.full_name),
          text(firstRelationItem(row.pets as SupabaseRelation<{ name?: string }>)?.name),
          money(row.total)
        ])
      };
    }
    case "estoque": {
      const result = await admin
        .from("stock_movements")
        .select("id, movement_type, quantity, unit_cost, reason, created_at, catalog_items(name, kind)")
        .eq("clinic_id", clinicId)
        .gte("created_at", rangeStart)
        .lte("created_at", rangeEnd)
        .order("created_at", { ascending: false })
        .limit(2000);
      if (result.error) throw result.error;
      return {
        title: "Relatório de Estoque",
        headers: ["Data", "Movimento", "Item", "Quantidade", "Custo", "Motivo"],
        rows: ((result.data ?? []) as Record<string, unknown>[]).map((row) => [
          dateLabel(row.created_at),
          text(row.movement_type),
          text(firstRelationItem(row.catalog_items as SupabaseRelation<{ name?: string }>)?.name),
          text(row.quantity),
          money(row.unit_cost),
          text(row.reason)
        ])
      };
    }
    case "auditoria": {
      const result = await admin
        .from("audit_events")
        .select("id, event_type, entity_type, entity_id, actor_user_id, payload, created_at")
        .eq("clinic_id", clinicId)
        .gte("created_at", rangeStart)
        .lte("created_at", rangeEnd)
        .order("created_at", { ascending: false })
        .limit(2000);
      if (result.error) throw result.error;
      return {
        title: "Relatório de Auditoria",
        headers: ["Data", "Evento", "Entidade", "Usuário", "Payload"],
        rows: ((result.data ?? []) as Record<string, unknown>[]).map((row) => [
          dateLabel(row.created_at),
          text(row.event_type),
          text(row.entity_type),
          text(row.actor_user_id),
          jsonPreview(row.payload)
        ])
      };
    }
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as ExportReportBody | null;
  const report = body?.report ?? "comercial";
  const format = body?.format === "pdf" ? "pdf" : "csv";
  const context = await getMobileAppContext(request, {
    clinicId: resolveRequestedClinicId(request, body?.clinicId)
  });

  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const permissionByReport: Record<ReportKind, string[]> = {
    agenda: ["agenda.read", "agenda.write", "reports.read"],
    comercial: ["quotes.read", "quotes.write", "quotes.convert", "reports.read"],
    estoque: ["stock.read", "stock.manage", "reports.read"],
    auditoria: ["audit.read", "reports.read"]
  };

  if (!context.hasAnyPermission(permissionByReport[report])) {
    return NextResponse.json({ error: "Sem permissão para exportar este relatório." }, { status: 403 });
  }

  const now = new Date();
  const defaultStart = new Date(now);
  defaultStart.setDate(now.getDate() - 29);
  const startDate = isoDate(body?.startDate, defaultStart);
  const endDate = isoDate(body?.endDate, now);

  try {
    const data = await loadReportRows(context.activeMembership.clinicId, report, startDate, endDate);
    const basename = `relatorio-${report}-${startDate}-${endDate}`;

    if (format === "pdf") {
      const bytes = buildPdf(data.title, `${startDate} até ${endDate}`, data.headers, data.rows);
      return new NextResponse(bytes, {
        status: 200,
        headers: {
          "content-type": "application/pdf",
          "content-disposition": `attachment; filename="${basename}.pdf"`,
          "cache-control": "no-store"
        }
      });
    }

    const csv = toCsv(data.headers, data.rows);
    return new NextResponse(Buffer.from(`\uFEFF${csv}`, "utf8"), {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${basename}.csv"`,
        "cache-control": "no-store"
      }
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Não foi possível exportar o relatório." },
      { status: 500 }
    );
  }
}
