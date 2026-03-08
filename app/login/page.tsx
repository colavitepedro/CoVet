"use client";

import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge, Button, Input } from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./login.module.css";

type AuthMode = "login" | "signup";

interface InvitationContextRow {
  clinic_id: string;
  clinic_name: string;
  email: string;
  role_name: string;
  role_code: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  expires_at: string;
}

function firstInvitation(value: InvitationContextRow[] | InvitationContextRow | null) {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function LoginPageFallback() {
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <header className={styles.head}>
          <h1 className={styles.title}>CoVet</h1>
          <p className={styles.subtitle}>Carregando acesso da clínica...</p>
        </header>
      </section>
    </main>
  );
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const inviteToken = searchParams.get("invite")?.trim() ?? "";
  const [mode, setMode] = useState<AuthMode>(inviteToken ? "signup" : "login");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [invitation, setInvitation] = useState<InvitationContextRow | null>(null);
  const [invitationLoading, setInvitationLoading] = useState(Boolean(inviteToken));

  useEffect(() => {
    async function loadInvitation() {
      if (!inviteToken || !supabase) {
        setInvitationLoading(false);
        return;
      }

      const { data, error } = await supabase.rpc("get_clinic_invitation_context", {
        p_token: inviteToken
      });

      if (error) {
        setInvitation(null);
        setErrorMessage("Não foi possível validar o convite informado.");
      } else {
        const nextInvitation = firstInvitation(data as InvitationContextRow[] | InvitationContextRow | null);
        setInvitation(nextInvitation);
        if (nextInvitation?.email) {
          setSignupEmail(nextInvitation.email);
          setLoginEmail(nextInvitation.email);
        }
      }

      setInvitationLoading(false);
    }

    void loadInvitation();
  }, [inviteToken, supabase]);

  useEffect(() => {
    setMode(inviteToken ? "signup" : "login");
  }, [inviteToken]);

  async function acceptInvitation() {
    if (!supabase || !inviteToken) {
      return { ok: true };
    }

    const { error } = await supabase.rpc("accept_clinic_invitation", {
      p_token: inviteToken
    });

    if (error) {
      return { ok: false, message: error.message };
    }

    return { ok: true };
  }

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!supabase) {
      setErrorMessage("Integração de dados não configurada. Verifique as variáveis de ambiente.");
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password: loginPassword
    });

    if (error) {
      setLoading(false);
      setErrorMessage(error.message);
      return;
    }

    const invitationResult = await acceptInvitation();
    setLoading(false);

    if (!invitationResult.ok) {
      setErrorMessage(invitationResult.message ?? "Não foi possível aceitar o convite.");
      return;
    }

    router.push("/");
    router.refresh();
  }

  async function handleSignUpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!supabase) {
      setErrorMessage("Integração de dados não configurada. Verifique as variáveis de ambiente.");
      return;
    }

    if (!inviteToken || !invitation || invitation.status !== "pending") {
      setErrorMessage("Cadastro disponível apenas com convite pendente válido.");
      return;
    }

    if (invitation.email.toLowerCase() !== signupEmail.trim().toLowerCase()) {
      setErrorMessage("Use o mesmo e-mail informado no convite.");
      return;
    }

    setLoading(true);

    const { data, error } = await supabase.auth.signUp({
      email: signupEmail.trim(),
      password: signupPassword,
      options: {
        data: {
          invitation_token: inviteToken
        }
      }
    });

    if (error) {
      setLoading(false);
      setErrorMessage(error.message);
      return;
    }

    if (data.session) {
      const invitationResult = await acceptInvitation();
      setLoading(false);

      if (!invitationResult.ok) {
        setErrorMessage(invitationResult.message ?? "Não foi possível ativar o convite.");
        return;
      }

      router.push("/");
      router.refresh();
      return;
    }

    setLoading(false);
    setSuccessMessage(
      "Conta criada. Se houver confirmação por e-mail, confirme o link e depois entre novamente usando este convite para ativar o acesso."
    );
    setMode("login");
    setLoginEmail(signupEmail.trim());
    setSignupPassword("");
  }

  const envMissing = !supabase;
  const inviteExpired = invitation?.status && invitation.status !== "pending";

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <header className={styles.head}>
          <h1 className={styles.title}>CoVet</h1>
          <p className={styles.subtitle}>
            Login por clínica com convite seguro e aprovação controlada.
          </p>
        </header>

        <div className={styles.body}>
          <div className={styles.modeTabs}>
            <button
              type="button"
              className={`${styles.modeTab} ${mode === "login" ? styles.modeTabActive : ""}`}
              onClick={() => {
                setMode("login");
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
            >
              Entrar
            </button>
            <button
              type="button"
              className={`${styles.modeTab} ${mode === "signup" ? styles.modeTabActive : ""}`}
              onClick={() => {
                setMode("signup");
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              disabled={!inviteToken}
            >
              Aceitar convite
            </button>
          </div>

          {invitation ? (
            <div className={styles.hint}>
              <p>
                Convite para <strong>{invitation.clinic_name}</strong>
              </p>
              <p>
                Papel: <Badge variant="blue">{invitation.role_name}</Badge>
              </p>
              <p>
                E-mail esperado: <strong>{invitation.email}</strong>
              </p>
            </div>
          ) : null}

          {inviteToken && invitationLoading ? (
            <p className={styles.hint}>Validando convite...</p>
          ) : null}

          {inviteToken && inviteExpired ? (
            <p className={styles.error}>Este convite não está mais pendente. Solicite um novo link ao administrador.</p>
          ) : null}

          {envMissing ? (
            <p className={styles.error}>
              Integração de dados não configurada. Ajuste as variáveis de ambiente.
            </p>
          ) : null}

          {mode === "login" ? (
            <form className={styles.formGrid} onSubmit={handleLoginSubmit}>
              <Input
                id="login-email"
                label="E-mail"
                helpText="Use o e-mail corporativo cadastrado para a clínica desejada."
                type="email"
                value={loginEmail}
                onChange={(event) => setLoginEmail(event.target.value)}
                placeholder="voce@empresa.com"
                required
              />
              <Input
                id="login-password"
                label="Senha"
                helpText="Senha da sua conta ativa."
                type="password"
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
                placeholder="Sua senha"
                required
              />
              <Button type="submit" disabled={loading || envMissing}>
                {loading ? "Entrando..." : inviteToken ? "Entrar e aceitar convite" : "Entrar"}
              </Button>
            </form>
          ) : (
            <form className={styles.formGrid} onSubmit={handleSignUpSubmit}>
              <Input
                id="signup-email"
                label="E-mail"
                helpText="Deve ser o mesmo e-mail usado pelo convite."
                type="email"
                value={signupEmail}
                onChange={(event) => setSignupEmail(event.target.value)}
                placeholder="voce@empresa.com"
                required
                disabled={Boolean(invitation?.email)}
              />
              <Input
                id="signup-password"
                label="Senha"
                helpText="Crie uma senha forte para ativar seu acesso."
                type="password"
                value={signupPassword}
                onChange={(event) => setSignupPassword(event.target.value)}
                placeholder="Crie uma senha forte"
                required
                minLength={6}
              />
              <Button type="submit" disabled={loading || envMissing || !inviteToken || inviteExpired || invitationLoading}>
                {loading ? "Ativando..." : "Criar conta e aceitar convite"}
              </Button>
            </form>
          )}

          {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
          {successMessage ? <p className={styles.success}>{successMessage}</p> : null}
          {!inviteToken ? (
            <p className={styles.hint}>
              O cadastro aberto foi descontinuado. Solicite um link de convite ao administrador da clínica.
            </p>
          ) : null}
        </div>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginPageFallback />}>
      <LoginPageContent />
    </Suspense>
  );
}