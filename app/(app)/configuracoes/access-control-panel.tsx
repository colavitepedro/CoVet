"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link2, MailPlus, RefreshCw } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CollapsibleCardSection,
  DataTable,
  Input,
  Select
} from "@/components/ui";
import { buildBrowserAppUrl } from "@/lib/app-url";
import {
  groupPermissionDefinitions,
  permissionDefinitions,
  resolvePermissionEnabled
} from "@/lib/permissions";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { isMissingFunctionError, isMissingRelationError } from "@/lib/supabase-errors";
import styles from "./configuracoes.module.css";

type SupabaseRelation<T> = T | T[] | null;

const SUPPORTED_ROLE_CODES = [
  "ADMIN",
  "RECEPCAO",
  "VETERINARIO",
  "BANHO_TOSA",
  "FINANCEIRO",
  "FUNCIONARIO",
  "ESTAGIARIO"
] as const;

interface RoleRow {
  id: string;
  code: string;
  name: string;
}

interface InvitationRole {
  code: string;
  name: string;
}

interface InvitationRow {
  id: string;
  email: string;
  token: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  roles: SupabaseRelation<InvitationRole>;
}

interface RolePermissionRow {
  role_id: string;
  permissions: SupabaseRelation<{ code: string | null }>;
}

interface ClinicRolePermissionRow {
  role_id: string;
  is_enabled: boolean | null;
  permissions: SupabaseRelation<{ code: string | null }>;
}

interface InvitationCreateResponse {
  error?: string;
  message?: string;
  inviteLink?: string;
  deliveryStatus?: "sent" | "failed";
}

interface AccessControlPanelProps {
  clinicId: string;
  currentUserId: string;
  permissions: string[];
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function formatDate(value: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(parsed);
}

function invitationStatusLabel(value: InvitationRow["status"]) {
  if (value === "pending") return "Pendente";
  if (value === "accepted") return "Aceito";
  if (value === "revoked") return "Revogado";
  return "Expirado";
}

function invitationStatusVariant(value: InvitationRow["status"]) {
  if (value === "accepted") return "green";
  if (value === "pending") return "orange";
  if (value === "expired") return "gray";
  return "red";
}

function sortRolesByPriority(roles: RoleRow[]) {
  const order: Record<string, number> = {
    ADMIN: 0,
    RECEPCAO: 1,
    VETERINARIO: 2,
    BANHO_TOSA: 3,
    FINANCEIRO: 4,
    FUNCIONARIO: 5,
    ESTAGIARIO: 6
  };

  return [...roles].sort((a, b) => {
    const diff = (order[a.code] ?? 99) - (order[b.code] ?? 99);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });
}

function getDefaultInviteRoleId(roles: RoleRow[]) {
  return (
    roles.find((role) => role.code === "RECEPCAO")?.id ??
    roles.find((role) => role.code !== "ADMIN")?.id ??
    roles[0]?.id ??
    ""
  );
}

function buildInviteLink(token: string) {
  return buildBrowserAppUrl(`/login?invite=${token}`);
}

function isLockedPermission(roleCode: string, permissionCode: string) {
  return roleCode === "ADMIN" && ["users.manage", "clinic.manage"].includes(permissionCode);
}

function permissionMetaLabel(baseEnabled: boolean, overrideEnabled?: boolean | null) {
  if (typeof overrideEnabled === "boolean") {
    return overrideEnabled ? "Liberado nesta clínica" : "Bloqueado nesta clínica";
  }

  return baseEnabled ? "Padrão do papel" : "Sem acesso por padrão";
}

export function AccessControlPanel({
  clinicId,
  currentUserId: _currentUserId,
  permissions
}: AccessControlPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [rolePermissions, setRolePermissions] = useState<RolePermissionRow[]>([]);
  const [clinicRolePermissions, setClinicRolePermissions] = useState<ClinicRolePermissionRow[]>([]);
  const [permissionOverridesAvailable, setPermissionOverridesAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [permissionUpdatingKey, setPermissionUpdatingKey] = useState<string | null>(null);

  const permissionLabelMap = useMemo(
    () => new Map(permissionDefinitions.map((definition) => [definition.code, definition.label])),
    []
  );

  const loadData = useCallback(
    async (showRefreshState: boolean) => {
      if (!supabase) {
        setErrorMessage(
          "Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY."
        );
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (showRefreshState) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setErrorMessage(null);

      const [rolesResult, invitationsResult] = await Promise.all([
        supabase.from("roles").select("id, code, name").in("code", [...SUPPORTED_ROLE_CODES]),
        supabase
          .from("clinic_invitations")
          .select("id, email, token, status, expires_at, accepted_at, revoked_at, roles(code, name)")
          .eq("clinic_id", clinicId)
          .order("created_at", { ascending: false })
      ]);

      const loadedRoles = sortRolesByPriority((rolesResult.data ?? []) as RoleRow[]);
      const roleIds = loadedRoles.map((role) => role.id);

      const [permissionsResult, clinicPermissionsResult] = await Promise.all([
        roleIds.length > 0
          ? supabase.from("role_permissions").select("role_id, permissions(code)").in("role_id", roleIds)
          : Promise.resolve({ data: [], error: null }),
        roleIds.length > 0
          ? supabase
              .from("clinic_role_permissions")
              .select("role_id, is_enabled, permissions(code)")
              .eq("clinic_id", clinicId)
              .in("role_id", roleIds)
          : Promise.resolve({ data: [], error: null })
      ]);

      const overridesMissing =
        clinicPermissionsResult.error &&
        isMissingRelationError(clinicPermissionsResult.error, ["clinic_role_permissions"]);

      if (
        rolesResult.error ||
        invitationsResult.error ||
        permissionsResult.error ||
        (clinicPermissionsResult.error && !overridesMissing)
      ) {
        setRoles([]);
        setInvitations([]);
        setRolePermissions([]);
        setClinicRolePermissions([]);
        setErrorMessage("Não foi possível carregar convites e permissões.");
      } else {
        setRoles(loadedRoles);
        setInvitations((invitationsResult.data ?? []) as InvitationRow[]);
        setRolePermissions((permissionsResult.data ?? []) as RolePermissionRow[]);
        setClinicRolePermissions(
          overridesMissing ? [] : ((clinicPermissionsResult.data ?? []) as ClinicRolePermissionRow[])
        );
        setPermissionOverridesAvailable(!overridesMissing);
        setInviteRoleId((current) => current || getDefaultInviteRoleId(loadedRoles));
      }

      setLoading(false);
      setRefreshing(false);
    },
    [clinicId, supabase]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const roleOptions = useMemo(
    () => [
      { value: "", label: "Selecione o papel" },
      ...roles.map((role) => ({ value: role.id, label: role.name }))
    ],
    [roles]
  );

  const groupedPermissions = useMemo(() => {
    const basePermissionMap = new Map<string, Set<string>>();
    const overridePermissionMap = new Map<string, Map<string, boolean>>();

    for (const row of rolePermissions) {
      const permission = firstRelationItem(row.permissions)?.code;
      if (!permission) continue;
      const current = basePermissionMap.get(row.role_id) ?? new Set<string>();
      current.add(permission);
      basePermissionMap.set(row.role_id, current);
    }

    for (const row of clinicRolePermissions) {
      const permission = firstRelationItem(row.permissions)?.code;
      if (!permission || typeof row.is_enabled !== "boolean") continue;
      const current = overridePermissionMap.get(row.role_id) ?? new Map<string, boolean>();
      current.set(permission, row.is_enabled);
      overridePermissionMap.set(row.role_id, current);
    }

    return groupPermissionDefinitions().map((group) => ({
      ...group,
      items: group.items.map((item) => ({
        ...item,
        roles: roles.map((role) => {
          const baseEnabled = basePermissionMap.get(role.id)?.has(item.code) ?? false;
          const overrideEnabled = overridePermissionMap.get(role.id)?.get(item.code);
          const enabled = resolvePermissionEnabled(baseEnabled, overrideEnabled);

          return {
            roleId: role.id,
            roleCode: role.code,
            roleName: role.name,
            baseEnabled,
            overrideEnabled,
            enabled,
            locked: isLockedPermission(role.code, item.code)
          };
        })
      }))
    }));
  }, [clinicRolePermissions, rolePermissions, roles]);

  async function handleCreateInvitation() {
    setErrorMessage(null);
    setFeedbackMessage(null);
    setGeneratedLink(null);

    if (!inviteRoleId || !inviteEmail.trim()) {
      setErrorMessage("Informe o e-mail e o papel para enviar o convite.");
      return;
    }

    setSubmitting(true);

    const response = await fetch("/api/invitations", {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        email: inviteEmail.trim().toLowerCase(),
        roleId: inviteRoleId
      })
    });

    const result = (await response.json().catch(() => null)) as InvitationCreateResponse | null;

    setSubmitting(false);

    if (!response.ok) {
      setErrorMessage(result?.error ?? "Não foi possível enviar o convite.");
      return;
    }

    setInviteEmail("");
    setGeneratedLink(result?.inviteLink ?? null);

    if (result?.deliveryStatus === "failed") {
      setErrorMessage(
        result.error ??
          "Convite criado, mas o e-mail não foi entregue. Copie o link manual abaixo enquanto a configuração é ajustada."
      );
    } else {
      setFeedbackMessage(result?.message ?? "Convite enviado com sucesso.");
    }

    await loadData(true);
  }

  async function handleRevokeInvitation(invitationId: string) {
    if (!supabase) return;
    setProcessingId(invitationId);
    setErrorMessage(null);
    setFeedbackMessage(null);

    const { error } = await supabase
      .from("clinic_invitations")
      .update({ status: "revoked", revoked_at: new Date().toISOString() })
      .eq("clinic_id", clinicId)
      .eq("id", invitationId);

    setProcessingId(null);

    if (error) {
      setErrorMessage("Não foi possível revogar o convite.");
      return;
    }

    setFeedbackMessage("Convite revogado.");
    await loadData(true);
  }

  async function handleTogglePermission(roleId: string, permissionCode: string, enabled: boolean) {
    if (!supabase) {
      return;
    }

    const permissionKey = `${roleId}:${permissionCode}`;
    setPermissionUpdatingKey(permissionKey);
    setErrorMessage(null);
    setFeedbackMessage(null);

    const { error } = await supabase.rpc("set_clinic_role_permission", {
      p_clinic_id: clinicId,
      p_role_id: roleId,
      p_permission_code: permissionCode,
      p_enabled: enabled
    });

    setPermissionUpdatingKey(null);

    if (error) {
      if (isMissingFunctionError(error, ["set_clinic_role_permission"])) {
        setPermissionOverridesAvailable(false);
        setErrorMessage(
          "Esta base ainda não recebeu a atualização de personalização de permissões."
        );
        return;
      }

      setErrorMessage(error.message || "Não foi possível atualizar a permissão.");
      return;
    }

    setFeedbackMessage(
      enabled
        ? "Permissão liberada para este papel na clínica atual."
        : "Permissão bloqueada para este papel na clínica atual."
    );
    await loadData(true);
  }

  async function copyInviteLink(link: string) {
    if (!navigator?.clipboard) return;
    await navigator.clipboard.writeText(link);
    setFeedbackMessage("Link do convite copiado.");
  }

  return (
    <div className={styles.page}>
      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      {feedbackMessage ? <p className={styles.success}>{feedbackMessage}</p> : null}

      <Card>
        <CardHeader
          title="Convites de acesso"
          description="Envie convites por e-mail com link seguro de ativação e mantenha o link manual como contingência."
          actions={
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadData(true)}
              disabled={loading || refreshing}
            >
              <RefreshCw size={15} className={refreshing ? styles.spin : undefined} /> Atualizar
            </Button>
          }
        />
        <CardBody>
          <div className={styles.clinicGrid}>
            <Input
              id="invite-email"
              label="E-mail do usuário"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="voce@clinica.com"
            />
            <Select
              id="invite-role"
              label="Papel"
              value={inviteRoleId}
              onChange={(event) => setInviteRoleId(event.target.value)}
              options={roleOptions}
            />
          </div>
          <div className={styles.actionsInline}>
            <Button type="button" onClick={() => void handleCreateInvitation()} disabled={submitting || loading}>
              <MailPlus size={14} /> {submitting ? "Enviando..." : "Enviar convite"}
            </Button>
            {generatedLink ? (
              <Button type="button" variant="secondary" onClick={() => void copyInviteLink(generatedLink)}>
                <Link2 size={14} /> Copiar link
              </Button>
            ) : null}
          </div>
          {generatedLink ? <p className={styles.info}>{generatedLink}</p> : null}
        </CardBody>
      </Card>

      <CollapsibleCardSection
        title="Convites emitidos"
        description="Histórico de convites pendentes, aceitos ou revogados."
        storageKey="config.convites"
      >
        <DataTable
          data={invitations}
          totalLabel={`${invitations.length} convite(s)`}
          emptyMessage={loading ? "Carregando convites..." : "Nenhum convite emitido."}
          columns={[
            { key: "email", header: "E-mail" },
            {
              key: "roles",
              header: "Papel",
              render: (row) => firstRelationItem(row.roles)?.name ?? "-"
            },
            {
              key: "status",
              header: "Status",
              render: (row) => (
                <Badge variant={invitationStatusVariant(row.status)}>
                  {invitationStatusLabel(row.status)}
                </Badge>
              )
            },
            {
              key: "expires_at",
              header: "Expira em",
              render: (row) => formatDate(row.expires_at)
            },
            {
              key: "token",
              header: "Link",
              render: (row) => (
                <div className={styles.actionsInline}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void copyInviteLink(buildInviteLink(row.token))}
                  >
                    Copiar
                  </Button>
                  {row.status === "pending" ? (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => void handleRevokeInvitation(row.id)}
                      disabled={processingId === row.id}
                    >
                      Revogar
                    </Button>
                  ) : null}
                </div>
              )
            }
          ]}
        />
      </CollapsibleCardSection>

      <CollapsibleCardSection
        title="Matriz de permissões"
        description="Permissões efetivas por papel nesta clínica. Os ajustes feitos aqui afetam apenas a clínica atual."
        storageKey="config.matriz-permissoes"
      >
        <div className={styles.actionsInline}>
          {permissions.map((permission) => (
            <Badge key={permission} variant="blue">
              {permissionLabelMap.get(permission) ?? permission}
            </Badge>
          ))}
        </div>
        {!permissionOverridesAvailable ? (
          <p className={styles.info}>
            Esta base ainda não recebeu a tabela de personalização de permissões. A matriz continua visível em modo leitura.
          </p>
        ) : null}
        <div className={styles.matrixWrap}>
          <table className={styles.matrixTable}>
            <thead>
              <tr>
                <th>Permissão</th>
                {roles.map((role) => (
                  <th key={role.id}>{role.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groupedPermissions.map((group) => (
                <React.Fragment key={group.group}>
                  <tr>
                    <td colSpan={roles.length + 1} className={styles.matrixGroup}>
                      {group.group}
                    </td>
                  </tr>
                  {group.items.map((item) => (
                    <tr key={item.code}>
                      <td>
                        <strong>{item.label}</strong>
                        <p className={styles.matrixDescription}>{item.description}</p>
                      </td>
                      {item.roles.map((role) => {
                        const permissionKey = `${role.roleId}:${item.code}`;
                        const toggleClassName = [
                          styles.permissionToggle,
                          role.enabled ? styles.permissionToggleEnabled : styles.permissionToggleDisabled,
                          typeof role.overrideEnabled === "boolean" ? styles.permissionToggleCustom : "",
                          role.locked ? styles.permissionToggleLocked : ""
                        ]
                          .filter(Boolean)
                          .join(" ");

                        return (
                          <td key={permissionKey} className={styles.permissionCell}>
                            <button
                              type="button"
                              className={toggleClassName}
                              onClick={() =>
                                void handleTogglePermission(role.roleId, item.code, !role.enabled)
                              }
                              disabled={
                                loading ||
                                refreshing ||
                                !permissionOverridesAvailable ||
                                role.locked ||
                                permissionUpdatingKey === permissionKey
                              }
                            >
                              <span className={styles.permissionToggleLabel}>
                                {role.enabled ? "Permitido" : "Bloqueado"}
                              </span>
                              <span className={styles.permissionToggleMeta}>
                                {role.locked
                                  ? "Obrigatório para admin"
                                  : permissionMetaLabel(role.baseEnabled, role.overrideEnabled)}
                              </span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleCardSection>
    </div>
  );
}
