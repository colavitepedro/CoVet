"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Select } from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./login.module.css";

type AuthMode = "login" | "signup";
type RequestedRole = "ESTAGIARIO" | "FUNCIONARIO";

export default function LoginPage() {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [mode, setMode] = useState<AuthMode>("login");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [requestedRole, setRequestedRole] = useState<RequestedRole>("FUNCIONARIO");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!supabase) {
      setErrorMessage(
        "Supabase n\u00e3o configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password: loginPassword
    });

    setLoading(false);

    if (error) {
      setErrorMessage(error.message);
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
      setErrorMessage(
        "Supabase n\u00e3o configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    setLoading(true);

    const { data, error } = await supabase.auth.signUp({
      email: signupEmail,
      password: signupPassword,
      options: {
        data: {
          requested_role: requestedRole
        }
      }
    });

    setLoading(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    if (data.session) {
      router.push("/aguardando-aprovacao");
      router.refresh();
      return;
    }

    setSuccessMessage(
      "Conta criada. Se houver confirma\u00e7\u00e3o de e-mail, confirme o link recebido. Depois disso, aguarde a aprova\u00e7\u00e3o do administrador."
    );
    setMode("login");
    setLoginEmail(signupEmail);
    setSignupPassword("");
  }

  const envMissing = !supabase;

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <header className={styles.head}>
          <h1 className={styles.title}>CoVet</h1>
          <p className={styles.subtitle}>
            Login da equipe com aprova\u00e7\u00e3o de acesso pelo administrador.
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
            >
              Criar conta
            </button>
          </div>

          {envMissing ? (
            <p className={styles.error}>
              Supabase n\u00e3o configurado. Crie `.env.local` com URL e ANON KEY.
            </p>
          ) : null}

          {mode === "login" ? (
            <form className={styles.formGrid} onSubmit={handleLoginSubmit}>
              <Input
                id="login-email"
                label="E-mail"
                type="email"
                value={loginEmail}
                onChange={(event) => setLoginEmail(event.target.value)}
                placeholder="voc\u00ea@empresa.com"
                required
              />
              <Input
                id="login-password"
                label="Senha"
                type="password"
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
                placeholder="Sua senha"
                required
              />
              <Button type="submit" disabled={loading || envMissing}>
                {loading ? "Entrando..." : "Entrar"}
              </Button>
            </form>
          ) : (
            <form className={styles.formGrid} onSubmit={handleSignUpSubmit}>
              <Input
                id="signup-email"
                label="E-mail"
                type="email"
                value={signupEmail}
                onChange={(event) => setSignupEmail(event.target.value)}
                placeholder="voc\u00ea@empresa.com"
                required
              />
              <Input
                id="signup-password"
                label="Senha"
                type="password"
                value={signupPassword}
                onChange={(event) => setSignupPassword(event.target.value)}
                placeholder="Crie uma senha forte"
                required
                minLength={6}
              />
              <Select
                id="signup-role"
                label="Papel solicitado"
                value={requestedRole}
                onChange={(event) =>
                  setRequestedRole(event.target.value as RequestedRole)
                }
                options={[
                  { value: "FUNCIONARIO", label: "Funcionário" },
                  { value: "ESTAGIARIO", label: "Estagi\u00e1rio" }
                ]}
              />
              <Button type="submit" disabled={loading || envMissing}>
                {loading ? "Enviando..." : "Solicitar acesso"}
              </Button>
            </form>
          )}

          {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
          {successMessage ? <p className={styles.success}>{successMessage}</p> : null}
          <p className={styles.hint}>
            O cadastro sempre entra como pendente e s\u00f3 \u00e9 liberado ap\u00f3s aprova\u00e7\u00e3o do administrador.
          </p>
        </div>
      </section>
    </main>
  );
}
