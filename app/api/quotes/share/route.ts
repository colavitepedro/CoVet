import { NextResponse } from "next/server";
import { resolveNotificationSenderConfig } from "@/lib/notifications/clinic-sender";
import { loadClinicSenderRow, type ClinicSenderRow } from "@/lib/notifications/load-clinic-sender";
import { sendTrackedNotification } from "@/lib/notifications/send-tracked-notification";
import { getRequestAppContext } from "@/lib/request-app-context";
import {
  buildQuoteEmailHtml,
  buildQuoteEmailSubject,
  buildQuoteShareMessage,
  type QuoteShareMessageContext
} from "@/lib/quote-sharing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

type QuoteShareChannel = "email" | "whatsapp";

interface QuoteSnapshotClinic {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  whatsappPhone?: string | null;
}

interface QuoteSnapshotCustomer {
  fullName?: string | null;
  email?: string | null;
  phone?: string | null;
}

interface QuoteSnapshotPet {
  name?: string | null;
}

interface QuoteContextSnapshot {
  clinic?: QuoteSnapshotClinic | null;
  customer?: QuoteSnapshotCustomer | null;
  pet?: QuoteSnapshotPet | null;
}

interface QuoteRow {
  id: string;
  quote_number: number | null;
  total: number | string | null;
  notes: string | null;
  expires_at: string | null;
  created_at: string;
  context_snapshot: unknown;
}

interface ShareContext {
  clinicName: string;
  clinicEmail: string | null;
  clinicPhone: string | null;
  clinicWhatsappPhone: string | null;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  petName: string;
  notes: string | null;
  quoteLabel: string;
  totalLabel: string;
  validityLabel: string;
}

function normalizeOptionalValue(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function normalizeDisplayValue(value: string | null | undefined, fallback: string) {
  return normalizeOptionalValue(value) ?? fallback;
}

function parseQuoteContextSnapshot(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as QuoteContextSnapshot;
}

function quoteNumberLabel(quote: QuoteRow) {
  return quote.quote_number ? `#${quote.quote_number}` : quote.id.slice(0, 8);
}

function toNumber(value: number | string | null | undefined) {
  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }

  return 0;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  }).format(value);
}

function formatDate(value: string | null) {
  if (!value) {
    return "Sem validade definida";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "Sem validade definida";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short"
  }).format(parsed);
}

function normalizeWhatsappPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("55")) return digits;
  if (digits.length >= 10 && digits.length <= 11) {
    return `55${digits}`;
  }
  return digits;
}

function buildShareContext(quote: QuoteRow, clinic: ClinicSenderRow): ShareContext {
  const snapshot = parseQuoteContextSnapshot(quote.context_snapshot);

  return {
    clinicName: normalizeDisplayValue(snapshot?.clinic?.name, clinic.name ?? "Clínica"),
    clinicEmail: normalizeOptionalValue(snapshot?.clinic?.email) ?? normalizeOptionalValue(clinic.email),
    clinicPhone: normalizeOptionalValue(snapshot?.clinic?.phone) ?? normalizeOptionalValue(clinic.phone),
    clinicWhatsappPhone:
      normalizeOptionalValue(snapshot?.clinic?.whatsappPhone) ??
      normalizeOptionalValue(clinic.whatsapp_phone),
    customerName: normalizeDisplayValue(snapshot?.customer?.fullName, "cliente"),
    customerEmail: normalizeOptionalValue(snapshot?.customer?.email),
    customerPhone: normalizeOptionalValue(snapshot?.customer?.phone),
    petName: normalizeDisplayValue(snapshot?.pet?.name, "não informado"),
    notes: normalizeOptionalValue(quote.notes),
    quoteLabel: quoteNumberLabel(quote),
    totalLabel: formatCurrency(toNumber(quote.total)),
    validityLabel: formatDate(quote.expires_at)
  };
}

export async function POST(request: Request) {
  const context = await getRequestAppContext();

  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!context.hasAnyPermission(["quotes.write", "quotes.convert", "clinic.manage"])) {
    return NextResponse.json({ error: "Sem permissão para enviar orçamento." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as
    | { quoteId?: string; channel?: QuoteShareChannel }
    | null;

  const quoteId = body?.quoteId?.trim();
  const channel: QuoteShareChannel = body?.channel === "whatsapp" ? "whatsapp" : "email";

  if (!quoteId) {
    return NextResponse.json({ error: "quoteId obrigatório" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const clinicId = context.activeMembership.clinicId;
  const [quoteResult, clinicResult] = await Promise.all([
    admin
      .from("quotes")
      .select("id, quote_number, total, notes, expires_at, created_at, context_snapshot")
      .eq("clinic_id", clinicId)
      .eq("id", quoteId)
      .maybeSingle(),
    loadClinicSenderRow(admin, clinicId)
  ]);

  if (quoteResult.error || !quoteResult.data) {
    return NextResponse.json({ error: "Orçamento não encontrado." }, { status: 404 });
  }

  if (clinicResult.error || !clinicResult.data) {
    return NextResponse.json(
      { error: "Não foi possível carregar os dados da clínica." },
      { status: 500 }
    );
  }

  const quote = quoteResult.data as QuoteRow;
  const clinic = clinicResult.data;
  const shareContext = buildShareContext(quote, clinic);
  const messageContext: QuoteShareMessageContext = {
    clinicName: shareContext.clinicName,
    clinicEmail: shareContext.clinicEmail,
    clinicPhone: shareContext.clinicPhone,
    clinicWhatsappPhone: shareContext.clinicWhatsappPhone,
    customerName: shareContext.customerName,
    petName: shareContext.petName,
    quoteLabel: shareContext.quoteLabel,
    totalLabel: shareContext.totalLabel,
    validityLabel: shareContext.validityLabel,
    notes: shareContext.notes
  };

  const subject = buildQuoteEmailSubject(messageContext);
  const bodyText = buildQuoteShareMessage(messageContext);
  const html = buildQuoteEmailHtml(messageContext);

  if (channel === "email") {
    const recipient = shareContext.customerEmail;

    if (!recipient) {
      return NextResponse.json(
        { error: "O cliente deste orçamento não possui e-mail cadastrado no contexto congelado." },
        { status: 400 }
      );
    }

    const sender = resolveNotificationSenderConfig(clinic, shareContext.clinicName);
    const dispatched = await sendTrackedNotification({
      admin,
      clinicId,
      channel: "email",
      recipient,
      subject,
      body: bodyText,
      payload: {
        source: "quote_share",
        html,
        fromEmail: sender.fromEmail ?? undefined,
        fromName: sender.fromName ?? undefined,
        replyTo: sender.replyTo ?? undefined
      },
      entityType: "quote",
      entityId: quote.id,
      createdBy: context.userId
    });

    await admin.from("quote_shares").insert({
      clinic_id: clinicId,
      quote_id: quote.id,
      channel: "email",
      recipient,
      message: bodyText,
      sent_by: context.userId,
      delivery_status: dispatched.status,
      sent_at: new Date().toISOString()
    });

    if (dispatched.status !== "sent") {
      return NextResponse.json(
        { error: dispatched.error ?? "Falha ao enviar o orçamento por e-mail." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: `Orçamento ${shareContext.quoteLabel} enviado para ${recipient}.`
    });
  }

  const recipientPhone = shareContext.customerPhone;

  if (!recipientPhone) {
    return NextResponse.json(
      { error: "O cliente deste orçamento não possui telefone para WhatsApp." },
      { status: 400 }
    );
  }

  const normalizedPhone = normalizeWhatsappPhone(recipientPhone);
  if (normalizedPhone.length < 12) {
    return NextResponse.json(
      { error: "Telefone do cliente inválido para envio via WhatsApp." },
      { status: 400 }
    );
  }

  const dispatched = await sendTrackedNotification({
    admin,
    clinicId,
    channel: "whatsapp",
    recipient: normalizedPhone,
    subject: null,
    body: bodyText,
    payload: {
      source: "quote_share"
    },
    entityType: "quote",
    entityId: quote.id,
    createdBy: context.userId
  });

  await admin.from("quote_shares").insert({
    clinic_id: clinicId,
    quote_id: quote.id,
    channel: "whatsapp",
    recipient: normalizedPhone,
    message: bodyText,
    sent_by: context.userId,
    delivery_status: dispatched.status,
    sent_at: new Date().toISOString()
  });

  if (dispatched.status !== "sent") {
    return NextResponse.json(
      { error: dispatched.error ?? "Falha ao enviar o orçamento por WhatsApp." },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    message: `Orçamento ${shareContext.quoteLabel} enviado por WhatsApp para ${normalizedPhone}.`
  });
}
