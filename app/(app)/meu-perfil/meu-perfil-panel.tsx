"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, CardBody, CardHeader, Input } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./meu-perfil.module.css";

interface MembershipSummary {
  clinicId: string;
  clinicName: string;
  roleName: string;
  activatedAt: string | null;
}

interface MeuPerfilPanelProps {
  currentUserId: string;
  userEmail: string;
  userDisplayName: string;
  userPhone: string;
  roleName: string;
  activeClinicName: string;
  memberships: MembershipSummary[];
  createdAt: string | null;
  lastSignInAt: string | null;
}

function formatDateTime(value: string | null) {
  if (!value) return "Não informado";

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "Não informado";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(parsed);
}

function normalizeOptionalValue(value: string) {
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

export function MeuPerfilPanel({
  currentUserId,
  userEmail,
  userDisplayName,
  userPhone,
  roleName,
  activeClinicName,
  memberships,
  createdAt,
  lastSignInAt
}: MeuPerfilPanelProps) {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [savedFullName, setSavedFullName] = useState(userDisplayName);
  const [savedPhone, setSavedPhone] = useState(userPhone);

  const [fullName, setFullName] = useState(userDisplayName);
  const [phone, setPhone] = useState(userPhone);
  const [email, setEmail] = useState(userEmail);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [securityErrorMessage, setSecurityErrorMessage] = useState<string | null>(null);
  const [securitySuccessMessage, setSecuritySuccessMessage] = useState<string | null>(null);

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!supabase) {
      setErrorMessage("Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.");
      return;
    }

    const nextFullName = fullName.trim();
    const nextPhone = normalizeOptionalValue(phone);
    const nextEmail = email.trim().toLowerCase();

    if (!nextFullName) {
      setErrorMessage("Informe o nome do usuário.");
      return;
    }

    if (!nextEmail) {
      setErrorMessage("Informe o e-mail de acesso.");
      return;
    }

    const metadataChanged = nextFullName !== savedFullName || (nextPhone ?? "") !== savedPhone;
    const emailChanged = nextEmail !== userEmail.toLowerCase();

    if (!metadataChanged && !emailChanged) {
      setSuccessMessage("Nenhuma alteração pendente no perfil.");
      return;
    }

    setSavingProfile(true);

    try {
      if (metadataChanged) {
        const { error } = await supabase.auth.updateUser({
          data: {
            full_name: nextFullName,
            display_name: nextFullName,
            phone: nextPhone
          }
        });

        if (error) {
          throw error;
        }

        setSavedFullName(nextFullName);
        setSavedPhone(nextPhone ?? "");
      }

      if (emailChanged) {
        const { error } = await supabase.auth.updateUser({ email: nextEmail });
        if (error) {
          throw error;
        }

        const { error: syncError } = await supabase.rpc("sync_my_membership_email", {
          p_email: nextEmail
        });

        if (syncError) {
          console.error(syncError);
        }
      }

      setSuccessMessage(
        emailChanged
          ? "Perfil atualizado. Se o Supabase exigir confirmação, finalize a troca de e-mail no link enviado."
          : "Perfil atualizado com sucesso."
      );
      router.refresh();
    } catch (error) {
      console.error(error);
      setErrorMessage(
        error instanceof Error ? error.message : "Não foi possível atualizar o perfil agora."
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSecurityErrorMessage(null);
    setSecuritySuccessMessage(null);

    if (!supabase) {
      setSecurityErrorMessage("Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.");
      return;
    }

    if (!newPassword.trim()) {
      setSecurityErrorMessage("Informe a nova senha.");
      return;
    }

    if (newPassword.length < 8) {
      setSecurityErrorMessage("A nova senha deve ter pelo menos 8 caracteres.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setSecurityErrorMessage("A confirmação da senha não confere.");
      return;
    }

    setSavingPassword(true);

    try {
      if (currentPassword.trim()) {
        const { error: reauthError } = await supabase.auth.signInWithPassword({
          email: email.trim() || userEmail,
          password: currentPassword
        });

        if (reauthError) {
          throw new Error("A senha atual informada não confere.");
        }
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        throw error;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSecuritySuccessMessage("Senha atualizada com sucesso.");
    } catch (error) {
      console.error(error);
      setSecurityErrorMessage(
        error instanceof Error ? error.message : "Não foi possível atualizar a senha agora."
      );
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Conta", "Meu Perfil"]}
        title="Meu Perfil"
        description="Atualize seus dados pessoais, e-mail de acesso e credenciais da conta."
      />

      <div className={styles.summaryGrid}>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>Usuário</span>
          <strong className={styles.summaryValue}>{fullName || "Usuário responsável"}</strong>
          <span className={styles.summarySubtle}>{email}</span>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>Papel ativo</span>
          <strong className={styles.summaryValue}>{roleName}</strong>
          <span className={styles.summarySubtle}>{activeClinicName}</span>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>Último acesso</span>
          <strong className={styles.summaryValue}>{formatDateTime(lastSignInAt)}</strong>
          <span className={styles.summarySubtle}>Conta criada em {formatDateTime(createdAt)}</span>
        </div>
      </div>

      <div className={styles.contentGrid}>
        <Card>
          <CardHeader
            title="Dados pessoais"
            description="Essas informações identificam o usuário no sistema e nos documentos emitidos."
          />
          <CardBody>
            {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
            {successMessage ? <p className={styles.success}>{successMessage}</p> : null}

            <form className={styles.formGrid} onSubmit={(event) => void handleSaveProfile(event)}>
              <Input
                id="profile-full-name"
                label="Nome completo"
                helpText="Usado em documentos, auditoria e identificações operacionais."
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Digite o nome completo"
                required
              />
              <Input
                id="profile-phone"
                type="tel"
                label="Telefone"
                helpText="Contato principal do usuário."
                mask="phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="(00) 00000-0000"
              />
              <Input
                id="profile-email"
                type="email"
                label="E-mail de acesso"
                helpText="Se alterado, o provedor pode exigir confirmação no endereço novo."
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="voce@clinica.com"
                required
              />
              <div className={styles.staticField}>
                <span className={styles.staticFieldLabel}>Identificador do usuário</span>
                <strong className={styles.staticFieldValue}>{currentUserId}</strong>
                <span className={styles.staticFieldHelp}>
                  Código técnico da conta, usado em integrações, auditoria e suporte. Esse dado não pode ser alterado pelo usuário.
                </span>
              </div>
              <div className={styles.actionsRow}>
                <Button type="submit" disabled={savingProfile}>
                  {savingProfile ? "Salvando perfil..." : "Salvar dados do perfil"}
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <Card id="seguranca">
          <CardHeader
            title="Segurança da conta"
            description="Altere a senha do acesso. Se preferir, informe a senha atual para validação antes da troca."
          />
          <CardBody>
            {securityErrorMessage ? <p className={styles.error}>{securityErrorMessage}</p> : null}
            {securitySuccessMessage ? <p className={styles.success}>{securitySuccessMessage}</p> : null}

            <form className={styles.formGrid} onSubmit={(event) => void handleChangePassword(event)}>
              <Input
                id="profile-current-password"
                type="password"
                label="Senha atual"
                helpText="Opcional. Se informada, validamos antes de aplicar a nova senha."
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                placeholder="********"
              />
              <Input
                id="profile-new-password"
                type="password"
                label="Nova senha"
                helpText="Use pelo menos 8 caracteres."
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="********"
                required
              />
              <Input
                id="profile-confirm-password"
                type="password"
                label="Confirmar nova senha"
                helpText="Repita exatamente a nova senha."
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="********"
                required
              />
              <div className={styles.actionsRow}>
                <Button type="submit" disabled={savingPassword}>
                  {savingPassword ? "Atualizando senha..." : "Atualizar senha"}
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Contexto da conta"
          description="Resumo operacional do usuário nas clínicas em que ele já está vinculado."
        />
        <CardBody>
          <div className={styles.contextGrid}>
            {memberships.map((membership) => (
              <div key={`${membership.clinicId}-${membership.roleName}`} className={styles.contextCard}>
                <div className={styles.contextHeader}>
                  <strong>{membership.clinicName}</strong>
                  <Badge variant={membership.clinicName === activeClinicName ? "blue" : "gray"}>
                    {membership.clinicName === activeClinicName ? "Clínica ativa" : membership.roleName}
                  </Badge>
                </div>
                <p className={styles.contextMeta}>
                  <span>Papel: {membership.roleName}</span>
                  <span>Ativado em {formatDateTime(membership.activatedAt)}</span>
                </p>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
