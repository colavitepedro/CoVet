import { NextResponse } from "next/server";
import { getMobileAppContext, resolveRequestedClinicId } from "@/lib/mobile-app-context";
import { shareQuote } from "@/lib/quotes/share-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

type QuoteShareChannel = "email" | "whatsapp";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | { quoteId?: string; channel?: QuoteShareChannel; clinicId?: string }
    | null;
  const context = await getMobileAppContext(request, {
    clinicId: resolveRequestedClinicId(request, body?.clinicId)
  });

  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!context.hasAnyPermission(["quotes.write", "quotes.convert", "clinic.manage"])) {
    return NextResponse.json({ error: "Sem permissão para enviar orçamento." }, { status: 403 });
  }

  const quoteId = body?.quoteId?.trim();
  const channel: QuoteShareChannel = body?.channel === "whatsapp" ? "whatsapp" : "email";
  if (!quoteId) {
    return NextResponse.json({ error: "quoteId obrigatório" }, { status: 400 });
  }

  const result = await shareQuote({
    admin: createSupabaseAdminClient(),
    clinicId: context.activeMembership.clinicId,
    quoteId,
    channel,
    userId: context.userId
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ ok: true, message: result.message });
}
