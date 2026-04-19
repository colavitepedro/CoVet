import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getMobileAppContext, resolveRequestedClinicId } from "@/lib/mobile-app-context";

export const runtime = "nodejs";

const VALID_PLATFORMS = new Set(["android", "ios", "web", "unknown"]);

function normalizePlatform(value: unknown) {
  if (typeof value !== "string") {
    return "unknown";
  }

  const normalized = value.trim().toLowerCase();
  return VALID_PLATFORMS.has(normalized) ? normalized : "unknown";
}

function normalizeOptionalText(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | {
        clinicId?: string;
        platform?: string;
        fcmToken?: string;
        deviceLabel?: string;
      }
    | null;
  const context = await getMobileAppContext(request, {
    clinicId: resolveRequestedClinicId(request, body?.clinicId)
  });

  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const fcmToken = normalizeOptionalText(body?.fcmToken);
  if (!fcmToken) {
    return NextResponse.json({ error: "fcmToken obrigatório" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const savedAt = new Date().toISOString();
  const { data, error } = await admin
    .from("mobile_device_tokens")
    .upsert(
      {
        clinic_id: context.activeMembership.clinicId,
        user_id: context.userId,
        platform: normalizePlatform(body?.platform),
        fcm_token: fcmToken,
        device_label: normalizeOptionalText(body?.deviceLabel),
        last_seen_at: savedAt,
        revoked_at: null
      },
      { onConflict: "clinic_id,user_id,fcm_token" }
    )
    .select("id, clinic_id, user_id, platform, last_seen_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, token: data });
}

export async function DELETE(request: Request) {
  const body = (await request.json().catch(() => null)) as { clinicId?: string; fcmToken?: string } | null;
  const context = await getMobileAppContext(request, {
    clinicId: resolveRequestedClinicId(request, body?.clinicId)
  });

  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const fcmToken = normalizeOptionalText(body?.fcmToken);
  if (!fcmToken) {
    return NextResponse.json({ error: "fcmToken obrigatório" }, { status: 400 });
  }

  const revokedAt = new Date().toISOString();
  const { error } = await createSupabaseAdminClient()
    .from("mobile_device_tokens")
    .update({ revoked_at: revokedAt, updated_at: revokedAt })
    .eq("clinic_id", context.activeMembership.clinicId)
    .eq("user_id", context.userId)
    .eq("fcm_token", fcmToken);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
