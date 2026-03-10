export type NotificationSenderMode = "clinic" | "custom";

export interface ClinicNotificationSenderSettings {
  name?: string | null;
  email?: string | null;
  notification_sender_mode?: string | null;
  notification_sender_name?: string | null;
  notification_sender_email?: string | null;
  notification_reply_to_email?: string | null;
}

export interface NotificationSenderConfig {
  fromEmail: string | null;
  fromName: string | null;
  replyTo: string | null;
}

function normalizeOptionalValue(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

export function resolveNotificationSenderConfig(
  clinic: ClinicNotificationSenderSettings | null | undefined,
  fallbackClinicName?: string | null
): NotificationSenderConfig {
  const mode: NotificationSenderMode =
    clinic?.notification_sender_mode === "custom" ? "custom" : "clinic";

  const clinicEmail = normalizeOptionalValue(clinic?.email);
  const customEmail = normalizeOptionalValue(clinic?.notification_sender_email);
  const fallbackNameValue = normalizeOptionalValue(fallbackClinicName);

  return {
    fromEmail: mode === "custom" ? customEmail ?? clinicEmail : clinicEmail ?? customEmail,
    fromName:
      normalizeOptionalValue(clinic?.notification_sender_name) ??
      normalizeOptionalValue(clinic?.name) ??
      fallbackNameValue,
    replyTo:
      normalizeOptionalValue(clinic?.notification_reply_to_email) ??
      clinicEmail ??
      customEmail
  };
}
