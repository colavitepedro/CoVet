import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

interface InvitationRow {
  id: string;
  email: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  expires_at: string;
}

function normalizeOptionalValue(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function normalizeErrorMessage(message: string) {
  const normalized = message.toLowerCase();

  if (normalized.includes("password should be at least")) {
    return "A senha deve ter pelo menos 8 caracteres.";
  }

  if (normalized.includes("already registered")) {
    return "Já existe uma conta para este e-mail. Entre com a senha existente para aceitar o convite.";
  }

  return message;
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | {
        token?: string;
        email?: string;
        password?: string;
      }
    | null;

  const token = normalizeOptionalValue(body?.token);
  const email = normalizeOptionalValue(body?.email)?.toLowerCase();
  const password = normalizeOptionalValue(body?.password);

  if (!token || !email || !password) {
    return NextResponse.json(
      { error: "Informe convite, e-mail e senha para criar a conta." },
      { status: 400 }
    );
  }

  if (!isUuid(token)) {
    return NextResponse.json({ error: "Convite inválido." }, { status: 400 });
  }

  if (password.length < 8) {
    return NextResponse.json(
      { error: "A senha deve ter pelo menos 8 caracteres." },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const invitationResult = await admin
    .from("clinic_invitations")
    .select("id, email, status, expires_at")
    .eq("token", token)
    .maybeSingle();

  const invitation = (invitationResult.data ?? null) as InvitationRow | null;

  if (invitationResult.error || !invitation) {
    return NextResponse.json({ error: "Convite não encontrado." }, { status: 404 });
  }

  if (invitation.status !== "pending") {
    return NextResponse.json(
      { error: "Este convite não está mais disponível." },
      { status: 409 }
    );
  }

  if (new Date(invitation.expires_at).getTime() <= Date.now()) {
    await admin
      .from("clinic_invitations")
      .update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("id", invitation.id);

    return NextResponse.json({ error: "Este convite expirou." }, { status: 409 });
  }

  if (invitation.email.toLowerCase() !== email) {
    return NextResponse.json(
      { error: "Use o mesmo e-mail informado no convite." },
      { status: 400 }
    );
  }

  const usersResult = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000
  });

  if (usersResult.error) {
    return NextResponse.json(
      { error: "Não foi possível verificar os usuários existentes." },
      { status: 500 }
    );
  }

  const existingUser =
    usersResult.data.users.find((user) => user.email?.toLowerCase() === email) ?? null;

  if (existingUser) {
    const hasConfirmedEmail = Boolean(
      (existingUser as { email_confirmed_at?: string | null }).email_confirmed_at
    );

    if (hasConfirmedEmail) {
      return NextResponse.json(
        {
          error:
            "Já existe uma conta confirmada para este e-mail. Entre com a senha existente para aceitar o convite."
        },
        { status: 409 }
      );
    }

    const updateResult = await admin.auth.admin.updateUserById(existingUser.id, {
      password,
      email_confirm: true,
      user_metadata: {
        ...(existingUser.user_metadata ?? {}),
        invitation_token: token
      }
    });

    if (updateResult.error) {
      return NextResponse.json(
        { error: normalizeErrorMessage(updateResult.error.message) },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      userId: existingUser.id,
      recoveredExistingUser: true
    });
  }

  const createResult = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      invitation_token: token
    }
  });

  if (createResult.error || !createResult.data.user) {
    return NextResponse.json(
      { error: normalizeErrorMessage(createResult.error?.message ?? "Não foi possível criar a conta.") },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    userId: createResult.data.user.id,
    recoveredExistingUser: false
  });
}
