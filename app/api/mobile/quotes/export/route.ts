import { jsPDF } from "jspdf";
import { NextResponse } from "next/server";
import { getMobileAppContext, resolveRequestedClinicId } from "@/lib/mobile-app-context";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

interface ExportQuoteBody {
  clinicId?: string;
  quoteId?: string;
  layout?: "complete" | "simple";
}

type SupabaseRelation<T> = T | T[] | null;

interface QuoteExportRow {
  id: string;
  quote_number: number | string | null;
  title: string | null;
  status: string | null;
  subtotal: number | string | null;
  discount_total: number | string | null;
  loyalty_discount: number | string | null;
  total: number | string | null;
  notes: string | null;
  expires_at: string | null;
  created_at: string | null;
  customers: SupabaseRelation<{ full_name: string | null; email?: string | null; phone?: string | null }>;
  pets: SupabaseRelation<{ name: string | null }>;
  clinics: SupabaseRelation<{ name: string | null; legal_name?: string | null; tax_id?: string | null }>;
}

interface QuoteItemExportRow {
  item_type: string | null;
  description: string | null;
  quantity: number | string | null;
  unit_price: number | string | null;
  item_discount: number | string | null;
  line_total: number | string | null;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) {
    return null;
  }
  return Array.isArray(value) ? value[0] ?? null : value;
}

function normalizeText(value: unknown, fallback = "") {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : fallback;
}

function money(value: unknown) {
  const amount = typeof value === "number" ? value : Number(String(value ?? "0").replace(",", "."));
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number.isFinite(amount) ? amount : 0
  );
}

function decimal(value: unknown) {
  const amount = typeof value === "number" ? value : Number(String(value ?? "0").replace(",", "."));
  return Number.isFinite(amount) ? amount : 0;
}

function dateLabel(value: string | null | undefined) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("pt-BR");
}

function quoteStatusLabel(status: string | null | undefined) {
  switch (status) {
    case "draft":
      return "Rascunho";
    case "sent":
      return "Enviado";
    case "approved":
      return "Aprovado";
    case "rejected":
      return "Rejeitado";
    case "converted":
      return "Convertido";
    default:
      return status ?? "-";
  }
}

function itemTypeLabel(type: string | null | undefined) {
  switch (type) {
    case "product":
      return "Produto";
    case "service":
      return "Serviço";
    case "grooming":
      return "Banho e tosa";
    case "package":
      return "Pacote";
    case "vaccine":
      return "Vacina";
    case "reward":
      return "Fidelidade";
    default:
      return type ?? "Item";
  }
}

function addWrappedLine(doc: jsPDF, text: string, x: number, y: number, width: number, lineHeight = 14) {
  const lines = doc.splitTextToSize(text, width) as string[];
  doc.text(lines, x, y);
  return y + Math.max(lines.length, 1) * lineHeight;
}

function buildQuotePdf(quote: QuoteExportRow, items: QuoteItemExportRow[], layout: "complete" | "simple") {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const margin = 42;
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin * 2;
  const clinic = firstRelationItem(quote.clinics);
  const customer = firstRelationItem(quote.customers);
  const pet = firstRelationItem(quote.pets);
  let y = margin;

  doc.setProperties({
    title: `Orçamento ${quote.quote_number ?? quote.id}`,
    subject: normalizeText(quote.title, "Orçamento CoVet"),
    author: "CoVet"
  });

  doc.setFillColor(0, 92, 122);
  doc.roundedRect(margin, y, 72, 30, 6, 6, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("CoVet", margin + 13, y + 21);

  doc.setTextColor(17, 24, 39);
  doc.setFontSize(18);
  doc.text(`Orçamento #${quote.quote_number ?? "-"}`, margin + 88, y + 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(82, 94, 111);
  doc.text(`${normalizeText(clinic?.name, "Clínica CoVet")} · ${quoteStatusLabel(quote.status)}`, margin + 88, y + 30);
  y += 58;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text(normalizeText(quote.title, "Orçamento"), margin, y);
  y += 20;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(55, 65, 81);
  const meta = [
    `Cliente: ${normalizeText(customer?.full_name, "Não informado")}`,
    `Pet: ${normalizeText(pet?.name, "Sem pet")}`,
    `Criado em: ${dateLabel(quote.created_at)}`,
    `Validade: ${dateLabel(quote.expires_at)}`
  ];
  for (const line of meta) {
    doc.text(line, margin, y);
    y += 14;
  }
  y += 10;

  doc.setDrawColor(209, 213, 219);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  doc.setFont("helvetica", "bold");
  doc.setTextColor(17, 24, 39);
  doc.text("Itens", margin, y);
  y += 16;

  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("Tipo", margin, y);
  doc.text("Descrição", margin + 82, y);
  doc.text("Qtd.", pageWidth - margin - 158, y, { align: "right" });
  doc.text("Unit.", pageWidth - margin - 88, y, { align: "right" });
  doc.text("Total", pageWidth - margin, y, { align: "right" });
  y += 8;
  doc.line(margin, y, pageWidth - margin, y);
  y += 15;

  doc.setFont("helvetica", "normal");
  doc.setTextColor(55, 65, 81);
  const visibleItems = items.length > 0 ? items : [{ description: "Nenhum item cadastrado" } as QuoteItemExportRow];
  for (const item of visibleItems) {
    if (y > 740) {
      doc.addPage();
      y = margin;
    }
    const description = normalizeText(item.description, "Item");
    doc.text(itemTypeLabel(item.item_type), margin, y);
    const nextY = addWrappedLine(doc, description, margin + 82, y, 210, 12);
    doc.text(decimal(item.quantity).toLocaleString("pt-BR"), pageWidth - margin - 158, y, { align: "right" });
    doc.text(money(item.unit_price), pageWidth - margin - 88, y, { align: "right" });
    doc.text(money(item.line_total), pageWidth - margin, y, { align: "right" });
    y = Math.max(nextY, y + 16);
  }

  y += 10;
  doc.line(pageWidth - margin - 180, y, pageWidth - margin, y);
  y += 16;
  const summary = [
    ["Subtotal", quote.subtotal],
    ["Descontos", quote.discount_total],
    ["Fidelidade", quote.loyalty_discount],
    ["Total", quote.total]
  ] as const;
  for (const [label, value] of summary) {
    doc.setFont("helvetica", label === "Total" ? "bold" : "normal");
    doc.text(label, pageWidth - margin - 180, y);
    doc.text(money(value), pageWidth - margin, y, { align: "right" });
    y += 15;
  }

  if (layout === "complete" && quote.notes?.trim()) {
    y += 16;
    doc.setFont("helvetica", "bold");
    doc.text("Observações", margin, y);
    y += 16;
    doc.setFont("helvetica", "normal");
    y = addWrappedLine(doc, quote.notes.trim(), margin, y, contentWidth, 13);
  }

  doc.setFontSize(8);
  doc.setTextColor(107, 114, 128);
  doc.text("Documento gerado pelo CoVet Mobile. Valores e condições sujeitos à validade do orçamento.", margin, 800);

  return doc;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as ExportQuoteBody | null;
  const context = await getMobileAppContext(request, {
    clinicId: resolveRequestedClinicId(request, body?.clinicId)
  });

  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!context.hasAnyPermission(["quotes.read", "quotes.write", "quotes.convert"])) {
    return NextResponse.json({ error: "Sem permissão para exportar orçamento." }, { status: 403 });
  }

  const quoteId = normalizeText(body?.quoteId);
  if (!quoteId) {
    return NextResponse.json({ error: "quoteId obrigatório" }, { status: 400 });
  }

  const clinicId = context.activeMembership.clinicId;
  const admin = createSupabaseAdminClient();
  const [quoteResult, itemsResult] = await Promise.all([
    admin
      .from("quotes")
      .select(
        "id, quote_number, title, status, subtotal, discount_total, loyalty_discount, total, notes, expires_at, created_at, customers(full_name, email, phone), pets!quotes_pet_clinic_fk(name), clinics(name, legal_name, tax_id)"
      )
      .eq("clinic_id", clinicId)
      .eq("id", quoteId)
      .maybeSingle(),
    admin
      .from("quote_items")
      .select("item_type, description, quantity, unit_price, item_discount, line_total")
      .eq("clinic_id", clinicId)
      .eq("quote_id", quoteId)
      .order("created_at", { ascending: true })
  ]);

  if (quoteResult.error || !quoteResult.data) {
    return NextResponse.json({ error: "Orçamento não encontrado." }, { status: 404 });
  }
  if (itemsResult.error) {
    return NextResponse.json({ error: "Não foi possível carregar os itens do orçamento." }, { status: 500 });
  }

  const doc = buildQuotePdf(
    quoteResult.data as QuoteExportRow,
    ((itemsResult.data ?? []) as QuoteItemExportRow[]),
    body?.layout === "simple" ? "simple" : "complete"
  );
  const bytes = Buffer.from(doc.output("arraybuffer"));
  const quoteNumber = quoteResult.data.quote_number ?? quoteResult.data.id;

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="orcamento-${quoteNumber}.pdf"`,
      "cache-control": "no-store"
    }
  });
}
