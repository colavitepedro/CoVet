import { NextResponse } from "next/server";
import { getMobileAppContext, resolveRequestedClinicId } from "@/lib/mobile-app-context";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

interface AcceptQuoteBody {
  clinicId?: string;
  quoteId?: string;
  signerName?: string;
  signerDocument?: string;
  signatureSvg?: string;
  deviceLabel?: string;
}

function normalizeText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as AcceptQuoteBody | null;
  const context = await getMobileAppContext(request, {
    clinicId: resolveRequestedClinicId(request, body?.clinicId)
  });

  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!context.hasAnyPermission(["quotes.write", "quotes.convert"])) {
    return NextResponse.json({ error: "Sem permissão para aprovar orçamento." }, { status: 403 });
  }

  const quoteId = normalizeText(body?.quoteId);
  const signerName = normalizeText(body?.signerName);
  const signerDocument = normalizeText(body?.signerDocument);
  const signatureSvg = normalizeText(body?.signatureSvg);
  const deviceLabel = normalizeText(body?.deviceLabel);

  if (!quoteId) {
    return NextResponse.json({ error: "quoteId obrigatório" }, { status: 400 });
  }
  if (signerName.length < 2) {
    return NextResponse.json({ error: "Informe o nome de quem aceitou." }, { status: 400 });
  }
  if (signatureSvg.length < 24) {
    return NextResponse.json({ error: "Assinatura inválida." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const clinicId = context.activeMembership.clinicId;
  const quoteResult = await admin
    .from("quotes")
    .select("id, status")
    .eq("clinic_id", clinicId)
    .eq("id", quoteId)
    .maybeSingle();

  if (quoteResult.error || !quoteResult.data) {
    return NextResponse.json({ error: "Orçamento não encontrado." }, { status: 404 });
  }

  if (quoteResult.data.status === "converted" || quoteResult.data.status === "rejected") {
    return NextResponse.json(
      { error: "Orçamentos convertidos ou rejeitados não podem receber aceite." },
      { status: 409 }
    );
  }

  const acceptanceResult = await admin.from("quote_acceptances").insert({
    clinic_id: clinicId,
    quote_id: quoteId,
    signer_name: signerName,
    signer_document: signerDocument || null,
    signature_svg: signatureSvg,
    accepted_by: context.userId,
    device_label: deviceLabel || "CoVet Mobile"
  });

  if (acceptanceResult.error) {
    return NextResponse.json(
      { error: acceptanceResult.error.message || "Não foi possível registrar o aceite." },
      { status: 409 }
    );
  }

  const updateResult = await admin
    .from("quotes")
    .update({ status: "approved", rejection_reason: null })
    .eq("clinic_id", clinicId)
    .eq("id", quoteId);

  if (updateResult.error) {
    return NextResponse.json(
      { error: "Aceite registrado, mas não foi possível aprovar o orçamento." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, message: "Aceite registrado e orçamento aprovado." });
}
