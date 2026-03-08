"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link2, MailPlus, RefreshCw } from "lucide-react";
import { Badge, Button, Card, CardBody, CardHeader, CollapsibleCardSection, DataTable, Input, Select } from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { groupPermissionDefinitions } from "@/lib/permissions";
import styles from "./configuracoes.module.css";

type SupabaseRelation<T> = T | T[] | null;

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

function buildInviteLink(token: string) {
  if (typeof window === "undefined") return `/login?invite=${token}`;
  return `${window.location.origin}/login?invite=${token}`;
}

export function AccessControlPanel({ clinicId, currentUserId, permissions }: AccessControlPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [rolePermissions, setRolePermissions] = useState<RolePermissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);

  const loadData = useCallback(async (showRefreshState: boolean) => {
    if (!supabase) {
      setErrorMessage("Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.");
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
      supabase.from("roles").select("id, code, name").in("code", ["ADMIN", "FUNCIONARIO", "ESTAGIARIO"]),
      supabase
        .from("clinic_invitations")
        .select("id, email, token, status, expires_at, accepted_at, revoked_at, roles(code, name)")
        .eq("clinic_id", clinicId)
        .order("created_at", { ascending: false })
    ]);

    const loadedRoles = sortRolesByPriority((rolesResult.data ?? []) as RoleRow[]);
    const roleIds = loadedRoles.map((role) => role.id);
    const permissionsResult = roleIds.length > 0
      ? await supabase
          .from("role_permissions")
          .select("role_id, permissions(code)")
          .in("role_id", roleIds)
      : { data: [], error: null };

    if (rolesResult.error || invitationsResult.error || permissionsResult.error) {
      setRoles([]);
      setInvitations([]);
      setRolePermissions([]);
      setErrorMessage("Não foi possível carregar convites e permissões.");
    } else {
      setRoles(loadedRoles);
      setInvitations((invitationsResult.data ?? []) as InvitationRow[]);
      setRolePermissions((permissionsResult.data ?? []) as RolePermissionRow[]);
      setInviteRoleId((current) => current || loadedRoles[1]?.id || loadedRoles[0]?.id || "");
    }

    setLoading(false);
    setRefreshing(false);
  }, [clinicId, supabase]);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const roleOptions = useMemo(
    () => [{ value: "", label: "Selecione o papel" }, ...roles.map((role) => ({ value: role.id, label: role.name }))],
    [roles]
  );

  const groupedPermissions = useMemo(() => {
    const permissionMap = new Map<string, Set<string>>();

    for (const row of rolePermissions) {
      const permission = firstRelationItem(row.permissions)?.code;
      if (!permission) continue;
      const current = permissionMap.get(row.role_id) ?? new Set<string>();
      current.add(permission);
      permissionMap.set(row.role_id, current);
    }

    return groupPermissionDefinitions().map((group) => ({
      ...group,
      items: group.items.map((item) => ({
        ...item,
        roles: roles.map((role) => ({
          roleId: role.id,
          roleName: role.name,
          enabled: permissionMap.get(role.id)?.has(item.code) ?? false
        }))
      }))
    }));
  }, [rolePermissions, roles]);

  async function handleCreateInvitation() {
    setErrorMessage(null);
    setFeedbackMessage(null);
    setGeneratedLink(null);

    if (!supabase || !inviteRoleId || !inviteEmail.trim()) {
      setErrorMessage("Informe e-mail e papel para gerar o convite.");
      return;
    }

    setSubmitting(true);

    const { data, error } = await supabase
      .from("clinic_invitations")
      .insert({
        clinic_id: clinicId,
        email: inviteEmail.trim().toLowerCase(),
        role_id: inviteRoleId,
        created_by: currentUserId
      })
      .select("token")
      .single();

    setSubmitting(false);

    if (error || !data?.token) {
      setErrorMessage("Não foi possível gerar o convite. Verifique se já existe um convite pendente para este e-mail.");
      return;
    }

    const inviteLink = buildInviteLink(data.token);
    setInviteEmail("");
    setGeneratedLink(inviteLink);
    setFeedbackMessage("Convite criado com sucesso.");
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
          description="Gere convites por clínica e compartilhe o link seguro de ativação."
          actions={
            <Button type="button" variant="secondary" onClick={() => void loadData(true)} disabled={loading || refreshing}>
              <RefreshCw size={15} className={refreshing ? styles.spin : undefined} /> Atualizar
            </Button>
          }
        />
        <CardBody>
          <div className={styles.clinicGrid}>
            <Input id="invite-email" label="E-mail do usuário" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="voce@clinica.com" />
            <Select id="invite-role" label="Papel" value={inviteRoleId} onChange={(event) => setInviteRoleId(event.target.value)} options={roleOptions} />
          </div>
          <div className={styles.actionsInline}>
            <Button type="button" onClick={() => void handleCreateInvitation()} disabled={submitting || loading}>
              <MailPlus size={14} /> {submitting ? "Gerando..." : "Gerar convite"}
            </Button>
            {generatedLink ? (
              <Button type="button" variant="secondary" onClick={() => void copyInviteLink(generatedLink)}>
                <Link2 size={14} /> Copiar link
              </Button>
            ) : null}
          </div>
          {generatedLink ? <p className={styles.success}>{generatedLink}</p> : null}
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
                render: (row) => <Badge variant={invitationStatusVariant(row.status)}>{invitationStatusLabel(row.status)}</Badge>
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
                    <Button type="button" variant="secondary" size="sm" onClick={() => void copyInviteLink(buildInviteLink(row.token))}>
                      Copiar
                    </Button>
                    {row.status === "pending" ? (
                      <Button type="button" variant="danger" size="sm" onClick={() => void handleRevokeInvitation(row.id)} disabled={processingId === row.id}>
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
        description="Perfis fixos com enforcement centralizado por tela e ação."
        storageKey="config.matriz-permissoes"
      >
          <div className={styles.actionsInline}>
            {permissions.map((permission) => (
              <Badge key={permission} variant="blue">{permission}</Badge>
            ))}
          </div>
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
                      <td colSpan={roles.length + 1} className={styles.matrixGroup}>{group.group}</td>
                    </tr>
                    {group.items.map((item) => (
                      <tr key={item.code}>
                        <td>
                          <strong>{item.label}</strong>
                          <p className={styles.matrixDescription}>{item.description}</p>
                        </td>
                        {item.roles.map((role) => (
                          <td key={`${item.code}-${role.roleId}`}>
                            <Badge variant={role.enabled ? "green" : "gray"}>{role.enabled ? "Permitido" : "Sem acesso"}</Badge>
                          </td>
                        ))}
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
