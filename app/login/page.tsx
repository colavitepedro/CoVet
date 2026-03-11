"use client";

import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge, Button, Input } from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./login.module.css";

type AuthMode = "login" | "signup" | "recover" | "reset";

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
  if (!value) {
    return null;
  }

  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value;
}

function normalizeAuthErrorMessage(message: string) {
  const normalized = message.toLowerCase();

  if (normalized.includes("invalid login credentials")) {
    return "E-mail ou senha inválidos.";
  }

  if (normalized.includes("email not confirmed")) {
    return "Sua conta ainda não está pronta para acesso. Reabra o convite e conclua a criação da conta.";
  }

  if (normalized.includes("same password")) {
    return "Escolha uma senha diferente da senha anterior.";
  }

  if (normalized.includes("password should be at least")) {
    return "A senha deve ter pelo menos 8 caracteres.";
  }

  return message;
}

function LoginPageFallback() {
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <header className={styles.head}>
          <span className={styles.eyebrow}>Gestao SaaS para clinicas veterinarias</span>
          <h1 className={styles.title}>CoVet</h1>
          <p className={styles.subtitle}>Operacao clinica, agenda e equipe com fluxo mais previsivel.</p>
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
  const recoveryIntent =
    searchParams.get("mode")?.trim() === "recovery" ||
    searchParams.get("type")?.trim() === "recovery";
  const authCode = searchParams.get("code")?.trim() ?? "";

  const [mode, setMode] = useState<AuthMode>(() =>
    inviteToken ? "signup" : recoveryIntent ? "recover" : "login"
  );
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetPasswordConfirmation, setResetPasswordConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [preparingRecovery, setPreparingRecovery] = useState(recoveryIntent);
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
        const nextInvitation = firstInvitation(
          data as InvitationContextRow[] | InvitationContextRow | null
        );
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
    if (inviteToken) {
      setMode("signup");
      return;
    }

    if (recoveryIntent) {
      setMode((current) => (current === "reset" ? current : "recover"));
      return;
    }

    setMode("login");
  }, [inviteToken, recoveryIntent]);

  useEffect(() => {
    if (!supabase) {
      setPreparingRecovery(false);
      return;
    }

    const authClient = supabase as NonNullable<typeof supabase>;
    let cancelled = false;

    const {
      data: { subscription }
    } = authClient.auth.onAuthStateChange((event, session) => {
      if (cancelled) {
        return;
      }

      if (event === "PASSWORD_RECOVERY" || (recoveryIntent && session)) {
        setMode("reset");
        setPreparingRecovery(false);
        setErrorMessage(null);
        setSuccessMessage("Defina sua nova senha para concluir a recuperação do acesso.");
      }
    });

    async function prepareRecovery() {
      if (!recoveryIntent) {
        setPreparingRecovery(false);
        return;
      }

      setPreparingRecovery(true);

      if (authCode) {
        const { error } = await authClient.auth.exchangeCodeForSession(authCode);

        if (cancelled) {
          return;
        }

        if (error) {
          setPreparingRecovery(false);
          setErrorMessage(
            normalizeAuthErrorMessage(
              error.message || "Não foi possível validar o link de recuperação."
            )
          );
          return;
        }

        setMode("reset");
        setPreparingRecovery(false);
        router.replace("/login?mode=recovery");
        return;
      }

      const {
        data: { session }
      } = await authClient.auth.getSession();

      if (cancelled) {
        return;
      }

      if (session) {
        setMode("reset");
        setSuccessMessage("Defina sua nova senha para concluir a recuperação do acesso.");
      }

      setPreparingRecovery(false);
    }

    void prepareRecovery();

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [authCode, recoveryIntent, router, supabase]);

  function clearMessages() {
    setErrorMessage(null);
    setSuccessMessage(null);
  }

  async function acceptInvitation() {
    if (!supabase || !inviteToken) {
      return { ok: true };
    }

    const { error } = await supabase.rpc("accept_clinic_invitation", {
      p_token: inviteToken
    });

    if (error) {
      return { ok: false, message: normalizeAuthErrorMessage(error.message) };
    }

    return { ok: true };
  }

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearMessages();

    if (!supabase) {
      setErrorMessage(
        "Integração de dados não configurada. Verifique as variáveis de ambiente."
      );
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail.trim(),
      password: loginPassword
    });

    if (error) {
      setLoading(false);
      setErrorMessage(normalizeAuthErrorMessage(error.message));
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
    clearMessages();

    if (!supabase) {
      setErrorMessage(
        "Integração de dados não configurada. Verifique as variáveis de ambiente."
      );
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

    if (signupPassword.length < 8) {
      setErrorMessage("A senha deve ter pelo menos 8 caracteres.");
      return;
    }

    setLoading(true);

    const response = await fetch("/api/auth/invite-signup", {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        token: inviteToken,
        email: signupEmail.trim(),
        password: signupPassword
      })
    });

    const result = (await response.json().catch(() => null)) as
      | {
          ok?: boolean;
          error?: string;
        }
      | null;

    if (!response.ok) {
      setLoading(false);
      setErrorMessage(
        normalizeAuthErrorMessage(result?.error ?? "Não foi possível criar a conta pelo convite.")
      );
      return;
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: signupEmail.trim(),
      password: signupPassword
    });

    if (signInError) {
      setLoading(false);
      setErrorMessage(normalizeAuthErrorMessage(signInError.message));
      return;
    }

    const invitationResult = await acceptInvitation();
    setLoading(false);

    if (!invitationResult.ok) {
      setErrorMessage(invitationResult.message ?? "Não foi possível ativar o convite.");
      return;
    }

    setSuccessMessage("Conta criada e acesso liberado com sucesso. Redirecionando...");
    setSignupPassword("");
    router.push("/");
    router.refresh();
  }

  async function handleForgotPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearMessages();

    if (!loginEmail.trim()) {
      setErrorMessage("Informe o e-mail da conta para enviar o link de recuperação.");
      return;
    }

    setLoading(true);

    const response = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        email: loginEmail.trim()
      })
    });

    const result = (await response.json().catch(() => null)) as
      | { error?: string; message?: string }
      | null;

    setLoading(false);

    if (!response.ok) {
      setErrorMessage(result?.error ?? "Não foi possível enviar o link de recuperação.");
      return;
    }

    setSuccessMessage(
      result?.message ??
        "Se o e-mail existir na base, você receberá um link para redefinir a senha."
    );
    setMode("recover");
  }

  async function handleResetPasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearMessages();

    if (!supabase) {
      setErrorMessage(
        "Integração de dados não configurada. Verifique as variáveis de ambiente."
      );
      return;
    }

    if (resetPassword.length < 8) {
      setErrorMessage("A nova senha deve ter pelo menos 8 caracteres.");
      return;
    }

    if (resetPassword !== resetPasswordConfirmation) {
      setErrorMessage("A confirmação da nova senha não confere.");
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.updateUser({
      password: resetPassword
    });

    setLoading(false);

    if (error) {
      setErrorMessage(normalizeAuthErrorMessage(error.message));
      return;
    }

    setSuccessMessage("Senha redefinida com sucesso. Redirecionando...");
    setResetPassword("");
    setResetPasswordConfirmation("");
    router.push("/");
    router.refresh();
  }

  const envMissing = !supabase;
  const inviteExpired = invitation?.status && invitation.status !== "pending";
  const showModeTabs = mode === "login" || mode === "signup";

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <header className={styles.head}>
          <span className={styles.eyebrow}>Gestao SaaS para clinicas veterinarias</span>
          <h1 className={styles.title}>CoVet</h1>
          <p className={styles.subtitle}>Operacao clinica, agenda e atendimento em uma interface mais clara.</p>
        </header>

        <div className={styles.body}>
          {showModeTabs ? (
            <div className={styles.modeTabs}>
              <button
                type="button"
                className={`${styles.modeTab} ${mode === "login" ? styles.modeTabActive : ""}`}
                onClick={() => {
                  setMode("login");
                  clearMessages();
                }}
              >
                Entrar
              </button>
              <button
                type="button"
                className={`${styles.modeTab} ${mode === "signup" ? styles.modeTabActive : ""}`}
                onClick={() => {
                  setMode("signup");
                  clearMessages();
                }}
                disabled={!inviteToken}
              >
                Aceitar convite
              </button>
            </div>
          ) : (
            <div className={styles.secondaryActions}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setMode("login");
                  clearMessages();
                }}
              >
                Voltar para entrar
              </Button>
            </div>
          )}

          {invitation ? (
            <section className={styles.contextPanel} aria-label="Detalhes do convite">
              <div className={styles.contextHeader}>
                <div>
                  <p className={styles.contextEyebrow}>Convite ativo</p>
                  <strong className={styles.contextTitle}>{invitation.clinic_name}</strong>
                </div>
                <Badge variant="blue">{invitation.role_name}</Badge>
              </div>
              <div className={styles.contextGrid}>
                <div className={styles.contextItem}>
                  <span className={styles.contextLabel}>Clinica</span>
                  <strong>{invitation.clinic_name}</strong>
                </div>
                <div className={styles.contextItem}>
                  <span className={styles.contextLabel}>E-mail esperado</span>
                  <strong>{invitation.email}</strong>
                </div>
              </div>
            </section>
          ) : null}

          {inviteToken && invitationLoading ? <p className={styles.hint}>Validando convite...</p> : null}

          {inviteToken && inviteExpired ? (
            <p className={styles.error}>
              Este convite não está mais pendente. Solicite um novo link ao administrador.
            </p>
          ) : null}

          {envMissing ? (
            <p className={styles.error}>
              Integração de dados não configurada. Ajuste as variáveis de ambiente.
            </p>
          ) : null}

          {mode === "login" ? (
            <>
              <form className={styles.formGrid} onSubmit={handleLoginSubmit}>
                <Input
                  id="login-email"
                  label="E-mail"
                  helpText="Use o e-mail corporativo cadastrado para a clínica desejada."
                  type="email"
                  value={loginEmail}
                  onChange={(event) => setLoginEmail(event.target.value)}
                  placeholder="voce@clinica.com"
                  required
                />
                <Input
                  id="login-password"
                  label="Senha"
                  helpText="Senha da sua conta ativa."
                  type="password"
                  allowPasswordToggle
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                  placeholder="Sua senha"
                  required
                />
                <Button type="submit" disabled={loading || envMissing}>
                  {loading ? "Entrando..." : inviteToken ? "Entrar e aceitar convite" : "Entrar"}
                </Button>
              </form>

              <div className={styles.secondaryActions}>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setMode("recover");
                    clearMessages();
                  }}
                >
                  Esqueci minha senha
                </Button>
              </div>
            </>
          ) : null}

          {mode === "signup" ? (
            <form className={styles.formGrid} onSubmit={handleSignUpSubmit}>
              <Input
                id="signup-email"
                label="E-mail"
                helpText="Deve ser o mesmo e-mail usado pelo convite."
                type="email"
                value={signupEmail}
                onChange={(event) => setSignupEmail(event.target.value)}
                placeholder="voce@clinica.com"
                required
                disabled={Boolean(invitation?.email)}
              />
              <Input
                id="signup-password"
                label="Senha"
                helpText="Crie uma senha forte para ativar seu acesso."
                type="password"
                allowPasswordToggle
                value={signupPassword}
                onChange={(event) => setSignupPassword(event.target.value)}
                placeholder="Crie uma senha forte"
                required
                minLength={8}
              />
              <Button
                type="submit"
                disabled={loading || envMissing || !inviteToken || inviteExpired || invitationLoading}
              >
                {loading ? "Ativando..." : "Criar conta e aceitar convite"}
              </Button>
            </form>
          ) : null}

          {mode === "recover" ? (
            <form className={styles.formGrid} onSubmit={handleForgotPassword}>
              <Input
                id="recover-email"
                label="E-mail da conta"
                helpText="Informe o e-mail usado para entrar no sistema."
                type="email"
                value={loginEmail}
                onChange={(event) => setLoginEmail(event.target.value)}
                placeholder="voce@clinica.com"
                required
              />
              <Button type="submit" disabled={loading || preparingRecovery}>
                {loading ? "Enviando..." : "Enviar link de recuperação"}
              </Button>
              <p className={styles.hint}>
                Você receberá um link para criar uma nova senha, sem depender do administrador.
              </p>
            </form>
          ) : null}

          {mode === "reset" ? (
            <form className={styles.formGrid} onSubmit={handleResetPasswordSubmit}>
              <Input
                id="reset-password"
                label="Nova senha"
                type="password"
                allowPasswordToggle
                value={resetPassword}
                onChange={(event) => setResetPassword(event.target.value)}
                placeholder="Digite a nova senha"
                minLength={8}
                required
              />
              <Input
                id="reset-password-confirmation"
                label="Confirmar nova senha"
                type="password"
                allowPasswordToggle
                value={resetPasswordConfirmation}
                onChange={(event) => setResetPasswordConfirmation(event.target.value)}
                placeholder="Repita a nova senha"
                minLength={8}
                required
              />
              <Button type="submit" disabled={loading || envMissing || preparingRecovery}>
                {loading ? "Salvando..." : "Salvar nova senha"}
              </Button>
            </form>
          ) : null}

          {preparingRecovery ? (
            <p className={styles.hint}>Validando o link de recuperação...</p>
          ) : null}

          {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
          {successMessage ? <p className={styles.success}>{successMessage}</p> : null}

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
