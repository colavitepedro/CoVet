import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACTIVE_CLINIC_COOKIE, ACTIVE_CLINIC_COOKIE_MAX_AGE } from "@/lib/active-clinic";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { clinicId?: string } | null;
  const clinicId = body?.clinicId?.trim();

  if (!clinicId) {
    return NextResponse.json({ error: "clinicId obrigatório" }, { status: 400 });
  }

  const membershipResult = await supabase
    .from("clinic_memberships")
    .select("clinic_id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .eq("clinic_id", clinicId)
    .limit(1)
    .maybeSingle();

  if (!membershipResult.data?.clinic_id) {
    return NextResponse.json({ error: "Clínica não permitida" }, { status: 403 });
  }

  const cookieStore = cookies();
  cookieStore.set({
    name: ACTIVE_CLINIC_COOKIE,
    value: clinicId,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ACTIVE_CLINIC_COOKIE_MAX_AGE
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const cookieStore = cookies();
  cookieStore.set({
    name: ACTIVE_CLINIC_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0
  });

  return NextResponse.json({ ok: true });
}
