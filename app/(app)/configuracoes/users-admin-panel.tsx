"use client";

import { CheckCircle2, RefreshCw, ShieldAlert, UserCheck, UserX } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  Input,
  Select
} from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./configuracoes.module.css";

type MembershipStatus = "invited" | "active" | "revoked";
type SupabaseRelation<T> = T | T[] | null;

interface RoleRow {
  id: string;
  code: string;
  name: string;
}

interface MembershipRole {
  code: string;
  name: string;
}

interface MembershipRow {
  id: string;
  user_id: string;
  role_id: string;
  status: MembershipStatus;
  invited_email: string | null;
  created_at: string;
  activated_at: string | null;
  revoked_at: string | null;
  roles: SupabaseRelation<MembershipRole>;
}

interface UsersAdminPanelProps {
  clinicId: string;
  clinicName: string;
  currentUserId: string;
}

interface MembershipUpdatePayload {
  status?: MembershipStatus;
  role_id?: string;
  activated_at?: string | null;
  revoked_at?: string | null;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value;
}

function formatDate(value: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(date);
}

function roleVariant(code: string) {
  if (code === "ADMIN") return "red";
  if (code === "ESTAGIARIO") return "orange";
  return "blue";
}

function statusVariant(status: MembershipStatus) {
  if (status === "active") return "green";
  if (status === "invited") return "orange";
  return "red";
}

function statusLabel(status: MembershipStatus) {
  if (status === "active") return "Ativo";
  if (status === "invited") return "Pendente";
  return "Revogado";
}

function displayEmail(row: MembershipRow) {
  if (row.invited_email) {
    return row.invited_email;
  }
  return `usuario-${row.user_id.slice(0, 8)}@nao-informado.local`;
}

function sortRolesByPriority(roles: RoleRow[]) {
  const order: Record<string, number> = {
    ESTAGIARIO: 0,
    FUNCIONARIO: 1,
    ADMIN: 2
  };
  return [...roles].sort((a, b) => {
    const diff = (order[a.code] ?? 99) - (order[b.code] ?? 99);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });
}

export function UsersAdminPanel({
  clinicId,
  clinicName,
  currentUserId
}: UsersAdminPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [memberships, setMemberships] = useState<MembershipRow[]>([]);
  const [selectedRoles, setSelectedRoles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordFeedback, setPasswordFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase) {
      setErrorMessage(
        "Supabase n\u00e3o configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    const [rolesResult, membershipsResult] = await Promise.all([
      supabase
        .from("roles")
        .select("id, code, name")
        .in("code", ["ADMIN", "FUNCIONARIO", "ESTAGIARIO"]),
      supabase
        .from("clinic_memberships")
        .select(
          "id, user_id, role_id, status, invited_email, created_at, activated_at, revoked_at, roles(code, name)"
        )
        .eq("clinic_id", clinicId)
        .order("created_at", { ascending: false })
    ]);

    if (rolesResult.error || membershipsResult.error) {
      setErrorMessage(
        "Falha ao carregar usu\u00e1rios/perfis. Verifique se seu usu\u00e1rio possui permiss\u00e3o users.manage."
      );
      setLoading(false);
      return;
    }

    const loadedRoles = sortRolesByPriority((rolesResult.data ?? []) as RoleRow[]);
    const loadedMemberships = (membershipsResult.data ?? []) as MembershipRow[];

    setRoles(loadedRoles);
    setMemberships(loadedMemberships);
    setSelectedRoles((prev) => {
      const next = { ...prev };
      for (const membership of loadedMemberships) {
        next[membership.id] = prev[membership.id] ?? membership.role_id;
      }
      return next;
    });

    setLoading(false);
  }, [clinicId, supabase]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const roleOptions = useMemo(
    () => roles.map((role) => ({ value: role.id, label: role.name })),
    [roles]
  );

  const pendingMemberships = useMemo(
    () => memberships.filter((membership) => membership.status === "invited"),
    [memberships]
  );

  const activeMemberships = useMemo(
    () => memberships.filter((membership) => membership.status === "active"),
    [memberships]
  );

  const revokedMemberships = useMemo(
    () => memberships.filter((membership) => membership.status === "revoked"),
    [memberships]
  );

  async function updateMembership(
    membershipId: string,
    payload: MembershipUpdatePayload,
    successMessage: string
  ) {
    if (!supabase) return;

    setProcessingId(membershipId);
    setErrorMessage(null);
    setFeedbackMessage(null);

    const { error } = await supabase
      .from("clinic_memberships")
      .update(payload)
      .eq("clinic_id", clinicId)
      .eq("id", membershipId);

    setProcessingId(null);

    if (error) {
      setErrorMessage("N\u00e3o foi poss\u00edvel atualizar o usu\u00e1rio. Tente novamente.");
      return;
    }

    setFeedbackMessage(successMessage);
    await loadData();
  }

  function getSelectedRoleId(membership: MembershipRow) {
    return selectedRoles[membership.id] ?? membership.role_id;
  }

  function getRoleData(membership: MembershipRow) {
    return firstRelationItem(membership.roles);
  }

  async function approveMembership(membership: MembershipRow) {
    await updateMembership(
      membership.id,
      {
        status: "active",
        role_id: getSelectedRoleId(membership),
        activated_at: new Date().toISOString(),
        revoked_at: null
      },
      "Usu\u00e1rio aprovado com sucesso."
    );
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordFeedback(null);

    if (!supabase) {
      setPasswordError(
        "Supabase n\u00e3o configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError("A nova senha deve ter pelo menos 8 caracteres.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("A confirma\u00e7\u00e3o da senha n\u00e3o confere.");
      return;
    }

    setPasswordLoading(true);

    const {
      data: { user },
      error: userError
    } = await supabase.auth.getUser();

    if (userError || !user?.email) {
      setPasswordLoading(false);
      setPasswordError("N\u00e3o foi poss\u00edvel validar o usu\u00e1rio autenticado.");
      return;
    }

    const { error: checkPasswordError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword
    });

    if (checkPasswordError) {
      setPasswordLoading(false);
      setPasswordError("A senha atual informada est\u00e1 incorreta.");
      return;
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword
    });

    setPasswordLoading(false);

    if (updateError) {
      setPasswordError("N\u00e3o foi poss\u00edvel alterar a senha. Tente novamente.");
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordFeedback("Senha alterada com sucesso.");
  }

  async function revokeMembership(membership: MembershipRow) {
    await updateMembership(
      membership.id,
      {
        status: "revoked",
        revoked_at: new Date().toISOString()
      },
      "Acesso revogado."
    );
  }

  async function reactivateMembership(membership: MembershipRow) {
    await updateMembership(
      membership.id,
      {
        status: "active",
        role_id: getSelectedRoleId(membership),
        activated_at: new Date().toISOString(),
        revoked_at: null
      },
      "Acesso reativado."
    );
  }

  async function saveRole(membership: MembershipRow) {
    await updateMembership(
      membership.id,
      {
        role_id: getSelectedRoleId(membership)
      },
      "Papel atualizado."
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Configura\u00e7\u00f5es", "Usu\u00e1rios"]}
        title="Gest\u00e3o de usu\u00e1rios e aprova\u00e7\u00f5es"
        description={`Controle de acesso da equipe da ${clinicName}.`}
        actions={
          <Button type="button" variant="secondary" onClick={() => void loadData()} disabled={loading}>
            <RefreshCw size={15} className={loading ? styles.spin : undefined} /> Atualizar
          </Button>
        }
      />

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      {feedbackMessage ? <p className={styles.success}>{feedbackMessage}</p> : null}
      {passwordError ? <p className={styles.error}>{passwordError}</p> : null}
      {passwordFeedback ? <p className={styles.success}>{passwordFeedback}</p> : null}

      <section className={styles.kpiGrid}>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>
            <ShieldAlert size={16} /> Pendentes
          </p>
          <p className={styles.kpiValue}>{pendingMemberships.length}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>
            <UserCheck size={16} /> Ativos
          </p>
          <p className={styles.kpiValue}>{activeMemberships.length}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>
            <UserX size={16} /> Revogados
          </p>
          <p className={styles.kpiValue}>{revokedMemberships.length}</p>
        </article>
      </section>

      <Card>
        <CardHeader
          title="Trocar senha"
          description="Altere sua senha de acesso ao sistema."
        />
        <CardBody>
          <form className={styles.passwordGrid} onSubmit={handleChangePassword}>
            <Input
              id="current-password"
              type="password"
              label="Senha atual"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              placeholder="Digite sua senha atual"
              required
            />
            <Input
              id="new-password"
              type="password"
              label="Nova senha"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="Digite a nova senha"
              minLength={8}
              required
            />
            <Input
              id="confirm-password"
              type="password"
              label="Confirmar nova senha"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Repita a nova senha"
              minLength={8}
              required
            />
            <div className={styles.passwordActions}>
              <Button type="submit" disabled={passwordLoading}>
                {passwordLoading ? "Alterando..." : "Alterar senha"}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Solicita\u00e7\u00f5es pendentes"
          description="Contas criadas por usu\u00e1rios que aguardam libera\u00e7\u00e3o do administrador."
        />
        <CardBody>
          <DataTable
            data={pendingMemberships}
            totalLabel={`${pendingMemberships.length} pendente(s)`}
            emptyMessage={
              loading
                ? "Carregando solicita\u00e7\u00f5es..."
                : "N\u00e3o h\u00e1 usu\u00e1rios pendentes de aprova\u00e7\u00e3o."
            }
            columns={[
              {
                key: "invited_email",
                header: "Usu\u00e1rio",
                render: (row) => displayEmail(row)
              },
              {
                key: "roles",
                header: "Papel solicitado",
                render: (row) => {
                  const role = getRoleData(row);
                  return role ? (
                    <Badge variant={roleVariant(role.code)}>{role.name}</Badge>
                  ) : (
                    <Badge variant="gray">Sem papel</Badge>
                  );
                }
              },
              {
                key: "created_at",
                header: "Solicitado em",
                render: (row) => formatDate(row.created_at)
              },
              {
                key: "role_id",
                header: "Definir papel",
                render: (row) => (
                  <Select
                    id={`pending-role-${row.id}`}
                    value={getSelectedRoleId(row)}
                    onChange={(event) =>
                      setSelectedRoles((prev) => ({
                        ...prev,
                        [row.id]: event.target.value
                      }))
                    }
                    options={roleOptions}
                  />
                )
              },
              {
                key: "status",
                header: "A\u00e7\u00f5es",
                render: (row) => (
                  <div className={styles.actionsInline}>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void approveMembership(row)}
                      disabled={processingId === row.id || loading}
                    >
                      <CheckCircle2 size={14} /> Aprovar
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => void revokeMembership(row)}
                      disabled={processingId === row.id || loading}
                    >
                      Revogar
                    </Button>
                  </div>
                )
              }
            ]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Usu\u00e1rios ativos"
          description="Equipe que j\u00e1 tem acesso liberado no sistema."
        />
        <CardBody>
          <DataTable
            data={activeMemberships}
            totalLabel={`${activeMemberships.length} ativo(s)`}
            emptyMessage={
              loading
                ? "Carregando usu\u00e1rios..."
                : "Nenhum usu\u00e1rio ativo encontrado."
            }
            columns={[
              {
                key: "invited_email",
                header: "Usu\u00e1rio",
                render: (row) => displayEmail(row)
              },
              {
                key: "status",
                header: "Status",
                render: (row) => (
                  <Badge variant={statusVariant(row.status)}>{statusLabel(row.status)}</Badge>
                )
              },
              {
                key: "role_id",
                header: "Papel",
                render: (row) => (
                  <Select
                    id={`active-role-${row.id}`}
                    value={getSelectedRoleId(row)}
                    onChange={(event) =>
                      setSelectedRoles((prev) => ({
                        ...prev,
                        [row.id]: event.target.value
                      }))
                    }
                    options={roleOptions}
                  />
                )
              },
              {
                key: "activated_at",
                header: "Ativado em",
                render: (row) => formatDate(row.activated_at)
              },
              {
                key: "id",
                header: "A\u00e7\u00f5es",
                render: (row) => (
                  <div className={styles.actionsInline}>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void saveRole(row)}
                      disabled={processingId === row.id || loading}
                    >
                      Salvar papel
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => void revokeMembership(row)}
                      disabled={
                        row.user_id === currentUserId ||
                        processingId === row.id ||
                        loading
                      }
                    >
                      Revogar
                    </Button>
                  </div>
                )
              }
            ]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Usu\u00e1rios revogados"
          description="Hist\u00f3rico de contas desativadas que podem ser reabilitadas."
        />
        <CardBody>
          <DataTable
            data={revokedMemberships}
            totalLabel={`${revokedMemberships.length} revogado(s)`}
            emptyMessage={
              loading
                ? "Carregando revogados..."
                : "Nenhum usu\u00e1rio revogado encontrado."
            }
            columns={[
              {
                key: "invited_email",
                header: "Usu\u00e1rio",
                render: (row) => displayEmail(row)
              },
              {
                key: "role_id",
                header: "Papel",
                render: (row) => {
                  const role = getRoleData(row);
                  return role ? (
                    <Badge variant={roleVariant(role.code)}>{role.name}</Badge>
                  ) : (
                    <Badge variant="gray">Sem papel</Badge>
                  );
                }
              },
              {
                key: "revoked_at",
                header: "Revogado em",
                render: (row) => formatDate(row.revoked_at)
              },
              {
                key: "status",
                header: "A\u00e7\u00f5es",
                render: (row) => (
                  <div className={styles.actionsInline}>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void reactivateMembership(row)}
                      disabled={processingId === row.id || loading}
                    >
                      Reativar acesso
                    </Button>
                  </div>
                )
              }
            ]}
          />
        </CardBody>
      </Card>
    </div>
  );
}
