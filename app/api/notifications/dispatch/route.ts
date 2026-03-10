import { NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import {
  resolveNotificationSenderConfig,
  type ClinicNotificationSenderSettings
} from "@/lib/notifications/clinic-sender";
import {
  dispatchNotification,
  type NotificationJobRecord
} from "@/lib/notifications/providers";
import { isMissingColumnError } from "@/lib/supabase-errors";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

interface NotificationJobRow extends NotificationJobRecord {
  clinic_id: string;
}

const OPTIONAL_NOTIFICATION_SENDER_COLUMNS = [
  "notification_sender_mode",
  "notification_sender_name",
  "notification_sender_email",
  "notification_reply_to_email"
] as const;

function buildQueuedJobPayload(
  job: NotificationJobRow,
  clinic: ClinicNotificationSenderSettings | null | undefined
) {
  if (job.channel !== "email") {
    return job.payload ?? {};
  }

  const sender = resolveNotificationSenderConfig(clinic, clinic?.name ?? null);

  return {
    ...(job.payload ?? {}),
    fromEmail: sender.fromEmail ?? undefined,
    fromName: sender.fromName ?? undefined,
    replyTo: sender.replyTo ?? undefined
  };
}

export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request, ["NOTIFICATIONS_DISPATCH_SECRET", "CRON_SECRET"])) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createSupabaseAdminClient();
  const now = new Date().toISOString();

  const { data: jobs, error } = await supabase
    .from("notification_jobs")
    .select("id, clinic_id, channel, recipient, subject, body, payload")
    .eq("status", "queued")
    .lte("scheduled_for", now)
    .order("scheduled_for", { ascending: true })
    .limit(25);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const queuedJobs = (jobs ?? []) as NotificationJobRow[];
  const clinicIds = Array.from(new Set(queuedJobs.map((job) => job.clinic_id)));
  const clinicMap = new Map<string, ClinicNotificationSenderSettings>();

  if (clinicIds.length > 0) {
    const extendedResult = await supabase
      .from("clinics")
      .select(
        "id, name, email, notification_sender_mode, notification_sender_name, notification_sender_email, notification_reply_to_email"
      )
      .in("id", clinicIds);

    let clinicsData: Array<ClinicNotificationSenderSettings & { id: string }> =
      (extendedResult.data ?? []) as Array<ClinicNotificationSenderSettings & { id: string }>;

    if (
      extendedResult.error &&
      isMissingColumnError(extendedResult.error, [...OPTIONAL_NOTIFICATION_SENDER_COLUMNS])
    ) {
      const fallbackResult = await supabase
        .from("clinics")
        .select("id, name, email")
        .in("id", clinicIds);

      clinicsData = (fallbackResult.data ?? []).map((clinic) => ({
        ...(clinic as { id: string; name: string | null; email: string | null }),
        notification_sender_mode: null,
        notification_sender_name: null,
        notification_sender_email: null,
        notification_reply_to_email: null
      })) as Array<ClinicNotificationSenderSettings & { id: string }>;
    }

    for (const clinic of clinicsData) {
      clinicMap.set(clinic.id, clinic);
    }
  }

  const results: Array<{ id: string; status: string; provider?: string; error?: string }> = [];

  for (const rawJob of queuedJobs) {
    const claimedAt = new Date().toISOString();
    const claimResult = await supabase
      .from("notification_jobs")
      .update({ status: "processing", updated_at: claimedAt })
      .eq("id", rawJob.id)
      .eq("status", "queued")
      .select("id")
      .maybeSingle();

    if (claimResult.error || !claimResult.data?.id) {
      continue;
    }

    const jobPayload = buildQueuedJobPayload(rawJob, clinicMap.get(rawJob.clinic_id));
    const sentAt = new Date().toISOString();

    try {
      const dispatched = await dispatchNotification({
        ...rawJob,
        payload: jobPayload
      });

      await supabase.from("notification_deliveries").insert({
        clinic_id: rawJob.clinic_id,
        job_id: rawJob.id,
        provider: dispatched.provider,
        external_id: dispatched.externalId ?? null,
        status: dispatched.status,
        response_payload: dispatched.payload ?? {},
        attempted_at: sentAt,
        created_by: null
      });

      await supabase
        .from("notification_jobs")
        .update({
          status: dispatched.status,
          sent_at: dispatched.status === "sent" ? sentAt : null,
          last_error: dispatched.error ?? null,
          updated_at: sentAt
        })
        .eq("id", rawJob.id);

      results.push({
        id: rawJob.id,
        status: dispatched.status,
        provider: dispatched.provider,
        error: dispatched.error
      });
    } catch (dispatchError) {
      const errorMessage =
        dispatchError instanceof Error ? dispatchError.message : "Falha inesperada ao despachar";

      await supabase.from("notification_deliveries").insert({
        clinic_id: rawJob.clinic_id,
        job_id: rawJob.id,
        provider: "internal-dispatch",
        external_id: null,
        status: "failed",
        response_payload: {
          error: errorMessage
        },
        attempted_at: sentAt,
        created_by: null
      });

      await supabase
        .from("notification_jobs")
        .update({
          status: "failed",
          sent_at: null,
          last_error: errorMessage,
          updated_at: sentAt
        })
        .eq("id", rawJob.id);

      results.push({
        id: rawJob.id,
        status: "failed",
        error: errorMessage
      });
    }
  }

  return NextResponse.json({ processed: results.length, results });
}

export async function GET(request: Request) {
  return POST(request);
}
