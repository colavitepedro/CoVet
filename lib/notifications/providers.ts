export interface NotificationJobRecord {
  id: string;
  clinic_id?: string;
  channel: "email" | "whatsapp";
  recipient: string;
  subject: string | null;
  body: string;
  payload?: Record<string, unknown> | null;
}

export interface NotificationDispatchResult {
  provider: string;
  status: "sent" | "failed";
  externalId?: string | null;
  payload?: Record<string, unknown>;
  error?: string;
}

function resolveRequiredEnv(name: string) {
  return process.env[name]?.trim() || null;
}

function normalizeOptionalString(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized ? normalized : null;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function dispatchNotification(
  job: NotificationJobRecord
): Promise<NotificationDispatchResult> {
  if (job.channel === "email") {
    return dispatchEmail(job);
  }

  return dispatchWhatsapp(job);
}

async function dispatchEmail(job: NotificationJobRecord): Promise<NotificationDispatchResult> {
  const apiKey = resolveRequiredEnv("RESEND_API_KEY");
  const fallbackFromEmail = resolveRequiredEnv("NOTIFICATIONS_FROM_EMAIL");
  const payload = job.payload ?? {};
  const fromEmail = normalizeOptionalString(payload.fromEmail) ?? fallbackFromEmail;
  const fromName = normalizeOptionalString(payload.fromName);
  const replyTo = normalizeOptionalString(payload.replyTo);
  const html =
    normalizeOptionalString(payload.html) ?? escapeHtml(job.body).replace(/\n/g, "<br />");

  if (!apiKey || !fromEmail) {
    return {
      provider: "resend",
      status: "failed",
      error: "Credenciais de e-mail não configuradas."
    };
  }

  const requestBody: Record<string, unknown> = {
    from: fromName ? `${fromName} <${fromEmail}>` : fromEmail,
    to: [job.recipient],
    subject: job.subject ?? "CoVet",
    html
  };

  if (replyTo) {
    requestBody.reply_to = replyTo;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": job.id
    },
    body: JSON.stringify(requestBody)
  });

  const responsePayload = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok) {
    return {
      provider: "resend",
      status: "failed",
      payload: responsePayload,
      error: String(responsePayload.message ?? "Falha ao enviar e-mail.")
    };
  }

  return {
    provider: "resend",
    status: "sent",
    externalId: typeof responsePayload.id === "string" ? responsePayload.id : null,
    payload: responsePayload
  };
}

async function dispatchWhatsapp(job: NotificationJobRecord): Promise<NotificationDispatchResult> {
  const accountSid = resolveRequiredEnv("TWILIO_ACCOUNT_SID");
  const authToken = resolveRequiredEnv("TWILIO_AUTH_TOKEN");
  const from = resolveRequiredEnv("TWILIO_WHATSAPP_FROM");

  if (!accountSid || !authToken || !from) {
    return {
      provider: "twilio-whatsapp",
      status: "failed",
      error: "Credenciais de WhatsApp não configuradas."
    };
  }

  const form = new URLSearchParams({
    To: job.recipient.startsWith("whatsapp:") ? job.recipient : `whatsapp:${job.recipient}`,
    From: from.startsWith("whatsapp:") ? from : `whatsapp:${from}`,
    Body: job.body
  });

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: form.toString()
    }
  );

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok) {
    return {
      provider: "twilio-whatsapp",
      status: "failed",
      payload,
      error: String(payload.message ?? "Falha ao enviar WhatsApp.")
    };
  }

  return {
    provider: "twilio-whatsapp",
    status: "sent",
    externalId: typeof payload.sid === "string" ? payload.sid : null,
    payload
  };
}
