import { NextResponse } from "next/server";
import {
  getMobileAppContext,
  resolveRequestedClinicId,
  serializeMobileAppContext
} from "@/lib/mobile-app-context";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const context = await getMobileAppContext(request, {
    clinicId: resolveRequestedClinicId(request)
  });

  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(serializeMobileAppContext(context));
}
