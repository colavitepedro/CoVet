import { NextResponse } from "next/server";
import {
  createSupabaseMobileClient,
  getMobileAppContext,
  resolveRequestedClinicId
} from "@/lib/mobile-app-context";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: { quoteId: string } }
) {
  const context = await getMobileAppContext(request, {
    clinicId: resolveRequestedClinicId(request)
  });

  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!context.hasAnyPermission(["quotes.read", "quotes.write", "quotes.convert"])) {
    return NextResponse.json({ error: "Sem permissão para visualizar orçamentos." }, { status: 403 });
  }

  const quoteId = params.quoteId?.trim();
  if (!quoteId) {
    return NextResponse.json({ error: "quoteId obrigatório" }, { status: 400 });
  }

  const supabase = createSupabaseMobileClient(context.accessToken);
  const clinicId = context.activeMembership.clinicId;
  const [quoteResult, itemsResult, sharesResult, acceptanceResult, redemptionsResult] =
    await Promise.all([
      supabase
        .from("quotes")
        .select(
          "id, quote_number, title, customer_id, pet_id, status, subtotal, discount_total, loyalty_discount, loyalty_points_redeemed, total, notes, expires_at, sent_at, approved_at, rejected_at, rejection_reason, converted_at, context_snapshot, created_at, updated_at, customers(full_name, email, phone), pets!quotes_pet_clinic_fk(name)"
        )
        .eq("clinic_id", clinicId)
        .eq("id", quoteId)
        .maybeSingle(),
      supabase
        .from("quote_items")
        .select(
          "id, item_type, description, quantity, unit_price, item_discount, line_total, catalog_item_id, package_id, vaccination_id, catalog_items(name, kind, grooming_service_kind, sku), packages(name, code), vaccinations(vaccine_name, dose)"
        )
        .eq("clinic_id", clinicId)
        .eq("quote_id", quoteId)
        .order("created_at", { ascending: true }),
      supabase
        .from("quote_shares")
        .select("id, channel, recipient, delivery_status, message, sent_at")
        .eq("clinic_id", clinicId)
        .eq("quote_id", quoteId)
        .order("sent_at", { ascending: false })
        .limit(50),
      supabase
        .from("quote_acceptances")
        .select("id, signer_name, signer_document, accepted_at, accepted_by, device_label")
        .eq("clinic_id", clinicId)
        .eq("quote_id", quoteId)
        .maybeSingle(),
      supabase
        .from("loyalty_redemptions")
        .select("id, points_spent, monetary_discount, status, created_at")
        .eq("clinic_id", clinicId)
        .eq("quote_id", quoteId)
        .order("created_at", { ascending: false })
        .limit(20)
    ]);

  if (quoteResult.error || !quoteResult.data) {
    return NextResponse.json({ error: "Orçamento não encontrado." }, { status: 404 });
  }

  if (itemsResult.error || sharesResult.error || redemptionsResult.error) {
    return NextResponse.json(
      { error: "Não foi possível carregar os detalhes do orçamento." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    quote: quoteResult.data,
    items: itemsResult.data ?? [],
    shares: sharesResult.data ?? [],
    acceptance: acceptanceResult.error ? null : acceptanceResult.data ?? null,
    redemptions: redemptionsResult.data ?? []
  });
}
