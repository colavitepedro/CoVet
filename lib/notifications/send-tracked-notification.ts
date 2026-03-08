import {
  dispatchNotification,
  type NotificationDispatchResult,
  type NotificationJobRecord
} from "@/lib/notifications/providers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

interface SendTrackedNotificationInput {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  clinicId?: string | null;
  channel: NotificationJobRecord["channel"];
  recipient: string;
  subject?: string | null;
  body: string;
  payload?: Record<string, unknown> | null;
  entityType?: string | null;
  entityId?: string | null;
  createdBy?: string | null;
}

export interface SendTrackedNotificationResult extends NotificationDispatchResult {
  jobId: string | null;
}

export async function sendTrackedNotification({
  admin,
  clinicId,
  channel,
  recipient,
  subject = null,
  body,
  payload = null,
  entityType = null,
  entityId = null,
  createdBy = null
}: SendTrackedNotificationInput): Promise<SendTrackedNotificationResult> {
  if (!clinicId) {
    const dispatched = await dispatchNotification({
      id: crypto.randomUUID(),
      channel,
      recipient,
      subject,
      body,
      payload
    });

    return {
      ...dispatched,
      jobId: null
    };
  }

  const { data: notificationJob, error: jobError } = await admin
    .from("notification_jobs")
    .insert({
      clinic_id: clinicId,
      channel,
      recipient,
      subject,
      body,
      entity_type: entityType,
      entity_id: entityId,
      payload: payload ?? {},
      created_by: createdBy
    })
    .select("id")
    .single();

  if (jobError || !notificationJob?.id) {
    return {
      jobId: null,
      provider: "internal-dispatch",
      status: "failed",
      error: "Não foi possível registrar o envio."
    };
  }

  const attemptedAt = new Date().toISOString();

  try {
    const dispatched = await dispatchNotification({
      id: notificationJob.id,
      clinic_id: clinicId,
      channel,
      recipient,
      subject,
      body,
      payload: payload ?? {}
    });

    await admin.from("notification_deliveries").insert({
      clinic_id: clinicId,
      job_id: notificationJob.id,
      provider: dispatched.provider,
      external_id: dispatched.externalId ?? null,
      status: dispatched.status,
      response_payload: dispatched.payload ?? {},
      attempted_at: attemptedAt,
      created_by: createdBy
    });

    await admin
      .from("notification_jobs")
      .update({
        status: dispatched.status,
        sent_at: dispatched.status === "sent" ? attemptedAt : null,
        last_error: dispatched.error ?? null,
        updated_at: attemptedAt
      })
      .eq("id", notificationJob.id);

    return {
      ...dispatched,
      jobId: notificationJob.id
    };
  } catch (dispatchError) {
    const errorMessage =
      dispatchError instanceof Error ? dispatchError.message : "Falha inesperada ao enviar";

    await admin.from("notification_deliveries").insert({
      clinic_id: clinicId,
      job_id: notificationJob.id,
      provider: "internal-dispatch",
      external_id: null,
      status: "failed",
      response_payload: { error: errorMessage },
      attempted_at: attemptedAt,
      created_by: createdBy
    });

    await admin
      .from("notification_jobs")
      .update({
        status: "failed",
        sent_at: null,
        last_error: errorMessage,
        updated_at: attemptedAt
      })
      .eq("id", notificationJob.id);

    return {
      jobId: notificationJob.id,
      provider: "internal-dispatch",
      status: "failed",
      error: errorMessage
    };
  }
}
