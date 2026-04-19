import { NextResponse } from "next/server";
import { getMobileAppContext, resolveRequestedClinicId, createSupabaseMobileClient } from "@/lib/mobile-app-context";
import { getRoleDisplayName } from "@/lib/roles";

export const runtime = "nodejs";

type SupabaseRelation<T> = T | T[] | null;

interface OverviewItem {
  id: string;
  title: string;
  description: string;
  target: {
    module: string;
    href: string;
  };
  tone: "neutral" | "warning" | "danger";
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) {
    return null;
  }

  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value;
}

function formatDateTime(value: string | null | undefined) {
  if (!value) {
    return "-";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(parsed);
}

function notificationTarget(entityType: string | null | undefined) {
  if (entityType === "quote") {
    return { module: "quotes", href: "/orcamentos" };
  }

  if (entityType === "clinic_invitation") {
    return { module: "settings", href: "/configuracoes" };
  }

  return { module: "settings", href: "/configuracoes" };
}

export async function GET(request: Request) {
  const context = await getMobileAppContext(request, {
    clinicId: resolveRequestedClinicId(request)
  });

  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createSupabaseMobileClient(context.accessToken);
  const clinicId = context.activeMembership.clinicId;
  const canManageUsers = context.hasPermission("users.manage");
  const canInspectNotifications = context.hasAnyPermission([
    "users.manage",
    "clinic.manage",
    "quotes.read",
    "quotes.write",
    "quotes.convert"
  ]);

  const [pendingInvitesResult, failedJobsResult, queuedJobsResult] = await Promise.all([
    canManageUsers
      ? supabase
          .from("clinic_invitations")
          .select("id, email, expires_at, roles(code, name)", { count: "exact" })
          .eq("clinic_id", clinicId)
          .eq("status", "pending")
          .order("created_at", { ascending: false })
          .limit(3)
      : Promise.resolve({ data: [], count: 0, error: null }),
    canInspectNotifications
      ? supabase
          .from("notification_jobs")
          .select("id, channel, recipient, entity_type, last_error, updated_at", { count: "exact" })
          .eq("clinic_id", clinicId)
          .eq("status", "failed")
          .order("updated_at", { ascending: false })
          .limit(4)
      : Promise.resolve({ data: [], count: 0, error: null }),
    canInspectNotifications
      ? supabase
          .from("notification_jobs")
          .select("id", { count: "exact", head: true })
          .eq("clinic_id", clinicId)
          .eq("status", "queued")
      : Promise.resolve({ data: null, count: 0, error: null })
  ]);

  const pendingInvitesCount = pendingInvitesResult.count ?? 0;
  const failedNotificationsCount = failedJobsResult.count ?? 0;
  const queuedNotificationsCount = queuedJobsResult.count ?? 0;
  const items: OverviewItem[] = [];

  for (const invite of pendingInvitesResult.data ?? []) {
    const role = firstRelationItem(invite.roles);
    items.push({
      id: `invite:${invite.id}`,
      title: `Convite pendente para ${invite.email}`,
      description: `${getRoleDisplayName(role?.code, role?.name)} · expira em ${formatDateTime(invite.expires_at)}`,
      target: { module: "settings", href: "/configuracoes" },
      tone: "warning"
    });
  }

  for (const job of failedJobsResult.data ?? []) {
    const target = notificationTarget(job.entity_type);
    items.push({
      id: `job:${job.id}`,
      title: `Falha no ${job.channel === "email" ? "e-mail" : job.channel === "push" ? "push" : "WhatsApp"} para ${job.recipient}`,
      description: job.last_error?.trim() || `Última tentativa em ${formatDateTime(job.updated_at)}`,
      target,
      tone: "danger"
    });
  }

  if (queuedNotificationsCount > 0) {
    items.push({
      id: "queue:notifications",
      title: `${queuedNotificationsCount} mensagem(ns) aguardando envio`,
      description: "A fila será processada automaticamente pelo agendador configurado.",
      target: { module: "settings", href: "/configuracoes" },
      tone: "neutral"
    });
  }

  return NextResponse.json({
    counts: {
      pendingInvites: pendingInvitesCount,
      failedNotifications: failedNotificationsCount,
      queuedNotifications: queuedNotificationsCount,
      attentionTotal: pendingInvitesCount + failedNotificationsCount
    },
    items
  });
}
