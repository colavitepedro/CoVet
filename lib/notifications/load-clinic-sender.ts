import { isMissingColumnError } from "@/lib/supabase-errors";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ClinicNotificationSenderSettings } from "@/lib/notifications/clinic-sender";

export interface ClinicSenderRow extends ClinicNotificationSenderSettings {
  id: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  whatsapp_phone?: string | null;
}

export const OPTIONAL_NOTIFICATION_SENDER_COLUMNS = [
  "notification_sender_mode",
  "notification_sender_name",
  "notification_sender_email",
  "notification_reply_to_email"
] as const;

export async function loadClinicSenderRow(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  clinicId: string
) {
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
        ...(fallbackResult.data as ClinicSenderRow),
        notification_sender_mode: null,
        notification_sender_name: null,
        notification_sender_email: null,
        notification_reply_to_email: null
      } satisfies ClinicSenderRow,
      error: null
    };
  }

  return {
    data: (extendedResult.data ?? null) as ClinicSenderRow | null,
    error: extendedResult.error
  };
}
