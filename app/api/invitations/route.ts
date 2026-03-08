import { NextResponse } from "next/server";
import {
  buildInvitationEmailHtml,
  buildInvitationEmailSubject,
  buildInvitationEmailText
} from "@/lib/auth-email";
import { buildRequestAppUrl } from "@/lib/app-url";
import { resolveNotificationSenderConfig } from "@/lib/notifications/clinic-sender";
import { loadClinicSenderRow } from "@/lib/notifications/load-clinic-sender";
import { sendTrackedNotification } from "@/lib/notifications/send-tracked-notification";
import { getRequestAppContext } from "@/lib/request-app-context";
import { getRoleDisplayName } from "@/lib/roles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

interface RoleRow {
  id: string;
  name: string | null;
}

function normalizeOptionalValue(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function formatDateTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "validade não informada";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(parsed);
}

export async function POST(request: Request) {
  const context = await getRequestAppContext();

  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!context.hasPermission("users.manage")) {
    return NextResponse.json({ error: "Sem permissão para convidar usuários." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as
    | {
        email?: string;
        roleId?: string;
      }
    | null;

  const email = normalizeOptionalValue(body?.email)?.toLowerCase();
  const roleId = normalizeOptionalValue(body?.roleId);

  if (!email || !roleId) {
    return NextResponse.json(
      { error: "Informe o e-mail e o perfil do convite." },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const clinicId = context.activeMembership.clinicId;

  const [clinicResult, roleResult] = await Promise.all([
    loadClinicSenderRow(admin, clinicId),
    admin.from("roles").select("id, name").eq("id", roleId).maybeSingle()
  ]);

  if (clinicResult.error || !clinicResult.data) {
    return NextResponse.json(
      { error: "Não foi possível carregar os dados da clínica." },
      { status: 500 }
    );
  }

  if (roleResult.error || !roleResult.data) {
    return NextResponse.json({ error: "Perfil de acesso inválido." }, { status: 400 });
  }

  const { data: invitation, error: invitationError } = await admin
    .from("clinic_invitations")
    .insert({
      clinic_id: clinicId,
      email,
      role_id: roleId,
      created_by: context.userId
    })
    .select("id, token, expires_at")
    .single();

  if (invitationError || !invitation?.token) {
    return NextResponse.json(
      {
        error:
          "Não foi possível criar o convite. Verifique se já existe um convite pendente para este e-mail."
      },
      { status: 409 }
    );
  }

  const clinic = clinicResult.data;
  const role = roleResult.data as RoleRow;
  const inviteLink = buildRequestAppUrl(`/login?invite=${invitation.token}`, request);
  const clinicName = clinic.name?.trim() || context.activeMembership.clinicName;
  const roleName = getRoleDisplayName(null, role.name);
  const sender = resolveNotificationSenderConfig(clinic, clinicName);
  const subject = buildInvitationEmailSubject({
    clinicName,
    roleName,
    invitedEmail: email,
    inviteLink,
    expiresLabel: formatDateTime(invitation.expires_at)
  });
  const bodyText = buildInvitationEmailText({
    clinicName,
    roleName,
    invitedEmail: email,
    inviteLink,
    expiresLabel: formatDateTime(invitation.expires_at)
  });
  const html = buildInvitationEmailHtml({
    clinicName,
    roleName,
    invitedEmail: email,
    inviteLink,
    expiresLabel: formatDateTime(invitation.expires_at)
  });

  const dispatched = await sendTrackedNotification({
    admin,
    clinicId,
    channel: "email",
    recipient: email,
    subject,
    body: bodyText,
    payload: {
      source: "clinic_invitation",
      html,
      fromEmail: sender.fromEmail ?? undefined,
      fromName: sender.fromName ?? undefined,
      replyTo: sender.replyTo ?? undefined
    },
    entityType: "clinic_invitation",
    entityId: invitation.id,
    createdBy: context.userId
  });

  return NextResponse.json({
    ok: true,
    inviteLink,
    invitationId: invitation.id,
    deliveryStatus: dispatched.status,
    message:
      dispatched.status === "sent"
        ? `Convite enviado para ${email}.`
        : "Convite criado, mas o e-mail não foi entregue. Use o link manual abaixo enquanto a configuração é ajustada.",
    error: dispatched.error ?? null
  });
}
