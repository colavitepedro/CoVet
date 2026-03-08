import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACTIVE_CLINIC_COOKIE, resolveActiveClinic } from "@/lib/active-clinic";
import {
  resolveNotificationSenderConfig,
  type ClinicNotificationSenderSettings
} from "@/lib/notifications/clinic-sender";
import {
  dispatchNotification,
  type NotificationJobRecord
} from "@/lib/notifications/providers";
import { hasAnyPermission, normalizePermissionCodes } from "@/lib/permissions";
import {
  buildQuoteEmailHtml,
  buildQuoteEmailSubject,
  buildQuoteShareMessage,
  type QuoteShareMessageContext
} from "@/lib/quote-sharing";
import { isMissingColumnError } from "@/lib/supabase-errors";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

type SupabaseRelation<T> = T | T[] | null;

interface MembershipRow {
  clinic_id: string;
  role_id: string;
  activated_at: string | null;
  clinics: SupabaseRelation<{ name: string | null }>;
}

interface RolePermissionRow {
  permissions: SupabaseRelation<{ code: string | null }>;
}

interface QuoteSnapshotClinic {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  whatsappPhone?: string | null;
}

interface QuoteSnapshotCustomer {
  fullName?: string | null;
  email?: string | null;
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

interface ClinicRow extends ClinicNotificationSenderSettings {
  id: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  whatsapp_phone?: string | null;
}

const OPTIONAL_NOTIFICATION_SENDER_COLUMNS = [
  "notification_sender_mode",
  "notification_sender_name",
  "notification_sender_email",
  "notification_reply_to_email"
] as const;

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) {
    return null;
  }

  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value;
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

function buildShareContext(quote: QuoteRow, clinic: ClinicRow) {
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
    petName: normalizeDisplayValue(snapshot?.pet?.name, "não informado"),
    notes: normalizeOptionalValue(quote.notes),
    quoteLabel: quoteNumberLabel(quote),
    totalLabel: formatCurrency(toNumber(quote.total)),
    validityLabel: formatDate(quote.expires_at)
  };
}

async function loadClinicRow(admin: ReturnType<typeof createSupabaseAdminClient>, clinicId: string) {
  const fullSelect =
    "id, name, email, phone, whatsapp_phone, notification_sender_mode, notification_sender_name, notification_sender_email, notification_reply_to_email";
  const baseSelect = "id, name, email, phone, whatsapp_phone";

  const extendedResult = await admin
    .from("clinics")
    .select(fullSelect)
    .eq("id", clinicId)
    .maybeSingle();

  if (
    extendedResult.error &&
    isMissingColumnError(extendedResult.error, [...OPTIONAL_NOTIFICATION_SENDER_COLUMNS])
  ) {
    const fallbackResult = await admin
      .from("clinics")
      .select(baseSelect)
      .eq("id", clinicId)
      .maybeSingle();

    if (fallbackResult.error || !fallbackResult.data) {
      return fallbackResult;
    }

    return {
      data: {
        ...(fallbackResult.data as ClinicRow),
        notification_sender_mode: null,
        notification_sender_name: null,
        notification_sender_email: null,
        notification_reply_to_email: null
      } satisfies ClinicRow,
      error: null
    };
  }

  return {
    data: (extendedResult.data ?? null) as ClinicRow | null,
    error: extendedResult.error
  };
}

export async function POST(request: Request) {
  const supabase = createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { quoteId?: string } | null;
  const quoteId = body?.quoteId?.trim();

  if (!quoteId) {
    return NextResponse.json({ error: "quoteId obrigatório" }, { status: 400 });
  }

  const membershipsResult = await supabase
    .from("clinic_memberships")
    .select("clinic_id, role_id, activated_at, clinics(name)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("activated_at", { ascending: false });

  const membershipRows = (membershipsResult.data ?? []) as MembershipRow[];
  const memberships = membershipRows.map((membership) => ({
    clinicId: membership.clinic_id,
    roleId: membership.role_id,
    activatedAt: membership.activated_at,
    clinicName: firstRelationItem(membership.clinics)?.name ?? "Clínica",
    roleName: "Usuário",
    themeId: "oceano"
  }));

  const activeMembership = resolveActiveClinic(
    memberships,
    cookies().get(ACTIVE_CLINIC_COOKIE)?.value ?? null
  );

  if (!activeMembership) {
    return NextResponse.json({ error: "Clínica ativa não encontrada" }, { status: 403 });
  }

  const rolePermissionsResult = await supabase
    .from("role_permissions")
    .select("permissions(code)")
    .eq("role_id", activeMembership.roleId);

  const permissions = normalizePermissionCodes(
    (rolePermissionsResult.data ?? []).map((row) => {
      const permission = firstRelationItem((row as RolePermissionRow).permissions);
      return permission?.code ?? null;
    })
  );

  if (!hasAnyPermission(permissions, ["quotes.write", "quotes.convert", "clinic.manage"])) {
    return NextResponse.json({ error: "Sem permissão para enviar orçamento" }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  const [quoteResult, clinicResult] = await Promise.all([
    admin
      .from("quotes")
      .select("id, quote_number, total, notes, expires_at, created_at, context_snapshot")
      .eq("clinic_id", activeMembership.clinicId)
      .eq("id", quoteId)
      .maybeSingle(),
    loadClinicRow(admin, activeMembership.clinicId)
  ]);

  if (quoteResult.error || !quoteResult.data) {
    return NextResponse.json({ error: "Orçamento não encontrado" }, { status: 404 });
  }

  if (clinicResult.error || !clinicResult.data) {
    return NextResponse.json(
      { error: "Não foi possível carregar os dados da clínica" },
      { status: 500 }
    );
  }

  const quote = quoteResult.data as QuoteRow;
  const clinic = clinicResult.data as ClinicRow;
  const shareContext = buildShareContext(quote, clinic);
  const recipient = shareContext.customerEmail;

  if (!recipient) {
    return NextResponse.json(
      { error: "O cliente deste orçamento não possui e-mail cadastrado no contexto congelado." },
      { status: 400 }
    );
  }

  const sender = resolveNotificationSenderConfig(clinic, shareContext.clinicName);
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
  const bodyText = buildQuoteShareMessage(messageContext);
  const subject = buildQuoteEmailSubject(messageContext);
  const html = buildQuoteEmailHtml(messageContext);

  const jobPayload = {
    source: "quote_share",
    fromEmail: sender.fromEmail ?? undefined,
    fromName: sender.fromName ?? undefined,
    replyTo: sender.replyTo ?? undefined,
    html
  };

  const { data: notificationJob, error: jobError } = await admin
    .from("notification_jobs")
    .insert({
      clinic_id: activeMembership.clinicId,
      channel: "email",
      recipient,
      subject,
      body: bodyText,
      entity_type: "quote",
      entity_id: quote.id,
      payload: jobPayload,
      created_by: user.id
    })
    .select("id")
    .single();

  if (jobError || !notificationJob?.id) {
    return NextResponse.json(
      { error: "Não foi possível registrar o envio do orçamento." },
      { status: 500 }
    );
  }

  const sentAt = new Date().toISOString();

  try {
    const dispatched = await dispatchNotification({
      id: notificationJob.id,
      clinic_id: activeMembership.clinicId,
      channel: "email",
      recipient,
      subject,
      body: bodyText,
      payload: jobPayload
    } satisfies NotificationJobRecord);

    await admin.from("notification_deliveries").insert({
      clinic_id: activeMembership.clinicId,
      job_id: notificationJob.id,
      provider: dispatched.provider,
      external_id: dispatched.externalId ?? null,
      status: dispatched.status,
      response_payload: dispatched.payload ?? {},
      attempted_at: sentAt,
      created_by: user.id
    });

    await admin
      .from("notification_jobs")
      .update({
        status: dispatched.status,
        sent_at: dispatched.status === "sent" ? sentAt : null,
        last_error: dispatched.error ?? null,
        updated_at: sentAt
      })
      .eq("id", notificationJob.id);

    await admin.from("quote_shares").insert({
      clinic_id: activeMembership.clinicId,
      quote_id: quote.id,
      channel: "email",
      recipient,
      message: bodyText,
      sent_by: user.id,
      delivery_status: dispatched.status,
      sent_at: sentAt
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
  } catch (dispatchError) {
    const errorMessage =
      dispatchError instanceof Error ? dispatchError.message : "Falha inesperada ao enviar";

    await admin.from("notification_deliveries").insert({
      clinic_id: activeMembership.clinicId,
      job_id: notificationJob.id,
      provider: "internal-dispatch",
      external_id: null,
      status: "failed",
      response_payload: {
        error: errorMessage
      },
      attempted_at: sentAt,
      created_by: user.id
    });

    await admin
      .from("notification_jobs")
      .update({
        status: "failed",
        sent_at: null,
        last_error: errorMessage,
        updated_at: sentAt
      })
      .eq("id", notificationJob.id);

    await admin.from("quote_shares").insert({
      clinic_id: activeMembership.clinicId,
      quote_id: quote.id,
      channel: "email",
      recipient,
      message: bodyText,
      sent_by: user.id,
      delivery_status: "failed",
      sent_at: sentAt
    });

    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
