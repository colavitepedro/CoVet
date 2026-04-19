import { NextResponse } from "next/server";
import { getMobileAppContext, serializeMobileAppContext } from "@/lib/mobile-app-context";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { clinicId?: string } | null;
  const clinicId = body?.clinicId?.trim();

  if (!clinicId) {
    return NextResponse.json({ error: "clinicId obrigatório" }, { status: 400 });
  }

  const context = await getMobileAppContext(request, { clinicId });

  if (!context) {
    return NextResponse.json({ error: "Clínica não permitida" }, { status: 403 });
  }

  return NextResponse.json({
    ok: true,
    context: serializeMobileAppContext(context)
  });
}
