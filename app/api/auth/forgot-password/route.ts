import { NextResponse } from "next/server";
import {
  buildPasswordResetEmailHtml,
  buildPasswordResetEmailSubject,
  buildPasswordResetEmailText
} from "@/lib/auth-email";
import { buildRequestAppUrl } from "@/lib/app-url";
import { resolveNotificationSenderConfig } from "@/lib/notifications/clinic-sender";
import { loadClinicSenderRow } from "@/lib/notifications/load-clinic-sender";
import { sendTrackedNotification } from "@/lib/notifications/send-tracked-notification";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

interface MembershipLookupRow {
  clinic_id: string;
  activated_at: string | null;
}

function normalizeOptionalValue(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { email?: string } | null;
  const email = normalizeOptionalValue(body?.email)?.toLowerCase();

  if (!email) {
    return NextResponse.json(
      { error: "Informe o e-mail para recuperar a senha." },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const recoveryRedirect = buildRequestAppUrl("/login?mode=recovery", request);

  const generateResult = await admin.auth.admin.generateLink({
    type: "recovery",
    email,
    options: {
      redirectTo: recoveryRedirect
    }
  });

  if (generateResult.error) {
    const normalized = generateResult.error.message.toLowerCase();
    if (normalized.includes("user not found")) {
      return NextResponse.json({
        ok: true,
        message: "Se o e-mail existir na base, você receberá um link para redefinir a senha."
      });
    }

    return NextResponse.json(
      { error: "Não foi possível preparar a recuperação de senha." },
      { status: 500 }
    );
  }

  const resetLink =
    generateResult.data.properties?.action_link ||
    buildRequestAppUrl("/login?mode=recovery", request);

  const membershipResult = await admin
    .from("clinic_memberships")
    .select("clinic_id, activated_at")
    .ilike("invited_email", email)
    .eq("status", "active")
    .order("activated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const membership = (membershipResult.data ?? null) as MembershipLookupRow | null;
  const clinicResult = membership?.clinic_id
    ? await loadClinicSenderRow(admin, membership.clinic_id)
    : { data: null, error: null };

  const clinicName = clinicResult.data?.name?.trim() || "CoVet";
  const sender = resolveNotificationSenderConfig(clinicResult.data, clinicName);
  const subject = buildPasswordResetEmailSubject({
    clinicName,
    resetLink,
    requestedEmail: email
  });
  const bodyText = buildPasswordResetEmailText({
    clinicName,
    resetLink,
    requestedEmail: email
  });
  const html = buildPasswordResetEmailHtml({
    clinicName,
    resetLink,
    requestedEmail: email
  });

  const dispatched = await sendTrackedNotification({
    admin,
    clinicId: membership?.clinic_id ?? null,
    channel: "email",
    recipient: email,
    subject,
    body: bodyText,
    payload: {
      source: "password_recovery",
      html,
      fromEmail: sender.fromEmail ?? undefined,
      fromName: sender.fromName ?? undefined,
      replyTo: sender.replyTo ?? undefined
    },
    entityType: "auth_recovery",
    entityId: null,
    createdBy: null
  });

  if (dispatched.status !== "sent") {
    return NextResponse.json(
      { error: dispatched.error ?? "Não foi possível enviar o e-mail de recuperação." },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    message: "Se o e-mail existir na base, você receberá um link para redefinir a senha."
  });
}
