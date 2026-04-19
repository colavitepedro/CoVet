export interface NotificationJobRecord {
  id: string;
  clinic_id?: string;
  channel: "email" | "whatsapp" | "push";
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

  if (job.channel === "whatsapp") {
    return dispatchWhatsapp(job);
  }

  return dispatchPush(job);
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

interface FirebaseServiceAccount {
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

function parseFirebaseServiceAccount(): FirebaseServiceAccount | null {
  const rawJson = resolveRequiredEnv("FIREBASE_SERVICE_ACCOUNT_JSON");
  if (rawJson) {
    try {
      return JSON.parse(rawJson) as FirebaseServiceAccount;
    } catch {
      return null;
    }
  }

  return {
    project_id: resolveRequiredEnv("FIREBASE_PROJECT_ID") ?? undefined,
    client_email: resolveRequiredEnv("FIREBASE_CLIENT_EMAIL") ?? undefined,
    private_key: resolveRequiredEnv("FIREBASE_PRIVATE_KEY") ?? undefined
  };
}

function base64Url(value: string | Buffer) {
  return Buffer.from(value)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function requestFirebaseAccessToken(account: Required<FirebaseServiceAccount>) {
  const crypto = await import("node:crypto");
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(
    JSON.stringify({
      iss: account.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600
    })
  );
  const unsignedJwt = `${header}.${claims}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsignedJwt);
  signer.end();
  const privateKey = account.private_key.replace(/\\n/g, "\n");
  const signature = base64Url(signer.sign(privateKey));
  const assertion = `${unsignedJwt}.${signature}`;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    }).toString()
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok || typeof payload.access_token !== "string") {
    throw new Error(String(payload.error_description ?? payload.error ?? "Falha ao autenticar no Firebase."));
  }

  return payload.access_token;
}

function stringifyDataPayload(payload: Record<string, unknown> | null | undefined) {
  const data: Record<string, string> = {};

  for (const [key, value] of Object.entries(payload ?? {})) {
    if (value === null || value === undefined) {
      continue;
    }

    data[key] = typeof value === "string" ? value : JSON.stringify(value);
  }

  return data;
}

async function dispatchPush(job: NotificationJobRecord): Promise<NotificationDispatchResult> {
  const account = parseFirebaseServiceAccount();

  if (!account?.project_id || !account.client_email || !account.private_key) {
    return {
      provider: "firebase-cloud-messaging",
      status: "failed",
      error: "Credenciais de push Firebase não configuradas."
    };
  }

  try {
    const accessToken = await requestFirebaseAccessToken({
      project_id: account.project_id,
      client_email: account.client_email,
      private_key: account.private_key
    });
    const response = await fetch(
      `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: {
            token: job.recipient,
            notification: {
              title: job.subject ?? "CoVet",
              body: job.body
            },
            data: stringifyDataPayload(job.payload),
            android: {
              priority: "HIGH",
              notification: {
                channel_id: "covet_operational_alerts"
              }
            },
            apns: {
              payload: {
                aps: {
                  sound: "default"
                }
              }
            }
          }
        })
      }
    );
    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;

    if (!response.ok) {
      return {
        provider: "firebase-cloud-messaging",
        status: "failed",
        payload,
        error: String(payload.error ?? "Falha ao enviar push.")
      };
    }

    return {
      provider: "firebase-cloud-messaging",
      status: "sent",
      externalId: typeof payload.name === "string" ? payload.name : null,
      payload
    };
  } catch (error) {
    return {
      provider: "firebase-cloud-messaging",
      status: "failed",
      error: error instanceof Error ? error.message : "Falha inesperada ao enviar push."
    };
  }
}
