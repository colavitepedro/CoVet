"use client";

import { CheckCircle2, Palette, RefreshCw, ShieldAlert, UserCheck, UserX } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CollapsibleCardSection,
  DataTable,
  Input,
  Select,
  Textarea
} from "@/components/ui";
import {
  createClinicUserDirectoryMap,
  formatClinicUserEmail,
  formatClinicUserName,
  listClinicUserDirectory,
  resolveClinicUserDisplayName,
  type ClinicUserDirectoryEntry
} from "@/lib/clinic-users";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import {
  DEFAULT_THEME_ID,
  THEME_OPTIONS,
  ThemeId,
  applyTheme,
  getThemeOption,
  initializeTheme,
  resolveThemeId,
  saveThemeToStorage
} from "@/lib/theme";
import {
  buildRoleOptions,
  getRoleDisplayName,
  getRoleVariant,
  sortRolesByPriority,
  SUPPORTED_ROLE_CODES
} from "@/lib/roles";
import { isMissingColumnError } from "@/lib/supabase-errors";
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
  initialThemeId: string;
  currentUserId: string;
  permissions: string[];
  canManageUsers: boolean;
  canManageClinic: boolean;
}

interface MembershipUpdatePayload {
  status?: MembershipStatus;
  role_id?: string;
  activated_at?: string | null;
  revoked_at?: string | null;
}

interface ClinicSettingsRow {
  name: string | null;
  theme_id: string | null;
  legal_name: string | null;
  tax_id: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  whatsapp_phone: string | null;
  notification_sender_mode: string | null;
  notification_sender_name: string | null;
  notification_sender_email: string | null;
  notification_reply_to_email: string | null;
  address_street: string | null;
  address_number: string | null;
  address_complement: string | null;
  address_district: string | null;
  address_city: string | null;
  address_state: string | null;
  address_zip: string | null;
  logo_url: string | null;
  quote_terms: string | null;
  quote_footer: string | null;
  default_quote_validity_days: number | null;
}

interface ClinicFormState {
  name: string;
  legalName: string;
  taxId: string;
  email: string;
  phone: string;
  website: string;
  whatsappPhone: string;
  notificationSenderMode: "clinic" | "custom";
  notificationSenderName: string;
  notificationSenderEmail: string;
  notificationReplyToEmail: string;
  addressStreet: string;
  addressNumber: string;
  addressComplement: string;
  addressDistrict: string;
  addressCity: string;
  addressState: string;
  addressZip: string;
  logoUrl: string;
  quoteTerms: string;
  quoteFooter: string;
  defaultQuoteValidityDays: string;
}

const OPTIONAL_NOTIFICATION_SENDER_COLUMNS = [
  "notification_sender_mode",
  "notification_sender_name",
  "notification_sender_email",
  "notification_reply_to_email"
] as const;

const CLINIC_BASE_SELECT =
  "name, theme_id, legal_name, tax_id, email, phone, website, whatsapp_phone, address_street, address_number, address_complement, address_district, address_city, address_state, address_zip, logo_url, quote_terms, quote_footer, default_quote_validity_days";

const CLINIC_NOTIFICATION_SENDER_SELECT = OPTIONAL_NOTIFICATION_SENDER_COLUMNS.join(", ");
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
  return row.invited_email ?? "Sem e-mail cadastrado";
}

function createDefaultClinicForm(name: string): ClinicFormState {
  return {
    name,
    legalName: "",
    taxId: "",
    email: "",
    phone: "",
    website: "",
    whatsappPhone: "",
    notificationSenderMode: "clinic",
    notificationSenderName: "",
    notificationSenderEmail: "",
    notificationReplyToEmail: "",
    addressStreet: "",
    addressNumber: "",
    addressComplement: "",
    addressDistrict: "",
    addressCity: "",
    addressState: "",
    addressZip: "",
    logoUrl: "",
    quoteTerms: "",
    quoteFooter: "",
    defaultQuoteValidityDays: "7"
  };
}

function mapClinicRowToForm(row: ClinicSettingsRow, fallbackName: string): ClinicFormState {
  return {
    name: row.name ?? fallbackName,
    legalName: row.legal_name ?? "",
    taxId: row.tax_id ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    website: row.website ?? "",
    whatsappPhone: row.whatsapp_phone ?? "",
    notificationSenderMode: row.notification_sender_mode === "custom" ? "custom" : "clinic",
    notificationSenderName: row.notification_sender_name ?? "",
    notificationSenderEmail: row.notification_sender_email ?? "",
    notificationReplyToEmail: row.notification_reply_to_email ?? "",
    addressStreet: row.address_street ?? "",
    addressNumber: row.address_number ?? "",
    addressComplement: row.address_complement ?? "",
    addressDistrict: row.address_district ?? "",
    addressCity: row.address_city ?? "",
    addressState: row.address_state ?? "",
    addressZip: row.address_zip ?? "",
    logoUrl: row.logo_url ?? "",
    quoteTerms: row.quote_terms ?? "",
    quoteFooter: row.quote_footer ?? "",
    defaultQuoteValidityDays: String(row.default_quote_validity_days ?? 7)
  };
}

function toNullableString(value: string) {
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function withDefaultNotificationSenderFields(
  row: Partial<ClinicSettingsRow> | null | undefined
): ClinicSettingsRow {
  return {
    name: row?.name ?? null,
    theme_id: row?.theme_id ?? null,
    legal_name: row?.legal_name ?? null,
    tax_id: row?.tax_id ?? null,
    email: row?.email ?? null,
    phone: row?.phone ?? null,
    website: row?.website ?? null,
    whatsapp_phone: row?.whatsapp_phone ?? null,
    notification_sender_mode: row?.notification_sender_mode ?? null,
    notification_sender_name: row?.notification_sender_name ?? null,
    notification_sender_email: row?.notification_sender_email ?? null,
    notification_reply_to_email: row?.notification_reply_to_email ?? null,
    address_street: row?.address_street ?? null,
    address_number: row?.address_number ?? null,
    address_complement: row?.address_complement ?? null,
    address_district: row?.address_district ?? null,
    address_city: row?.address_city ?? null,
    address_state: row?.address_state ?? null,
    address_zip: row?.address_zip ?? null,
    logo_url: row?.logo_url ?? null,
    quote_terms: row?.quote_terms ?? null,
    quote_footer: row?.quote_footer ?? null,
    default_quote_validity_days: row?.default_quote_validity_days ?? null
  };
}

export function UsersAdminPanel({
  clinicId,
  clinicName,
  initialThemeId,
  currentUserId,
  permissions: _permissions,
  canManageUsers,
  canManageClinic
}: UsersAdminPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [memberships, setMemberships] = useState<MembershipRow[]>([]);
  const [clinicUsers, setClinicUsers] = useState<ClinicUserDirectoryEntry[]>([]);
  const [selectedRoles, setSelectedRoles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordFeedback, setPasswordFeedback] = useState<string | null>(null);
  const [clinicForm, setClinicForm] = useState<ClinicFormState>(() =>
    createDefaultClinicForm(clinicName)
  );
  const [clinicSaving, setClinicSaving] = useState(false);
  const [clinicSenderFieldsAvailable, setClinicSenderFieldsAvailable] = useState(true);
  const [selectedThemeId, setSelectedThemeId] = useState<ThemeId>(DEFAULT_THEME_ID);
  const [themeSaving, setThemeSaving] = useState(false);
  const [themeFeedback, setThemeFeedback] = useState<string | null>(null);

  const loadData = useCallback(
    async (showRefreshState: boolean) => {
      if (!supabase) {
        setErrorMessage("Integração de dados não configurada. Verifique as variáveis de ambiente.");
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

      const errors: string[] = [];

      if (canManageUsers) {
        const [rolesResult, membershipsResult, userDirectory] = await Promise.all([
          supabase
            .from("roles")
            .select("id, code, name")
            .in("code", [...SUPPORTED_ROLE_CODES]),
          supabase
            .from("clinic_memberships")
            .select(
              "id, user_id, role_id, status, invited_email, created_at, activated_at, revoked_at, roles(code, name)"
            )
            .eq("clinic_id", clinicId)
            .order("created_at", { ascending: false }),
          listClinicUserDirectory(supabase, clinicId)
        ]);

        if (rolesResult.error || membershipsResult.error) {
          errors.push("Falha ao carregar usuários/perfis.");
        } else {
          const loadedRoles = sortRolesByPriority((rolesResult.data ?? []) as RoleRow[]);
          const loadedMemberships = (membershipsResult.data ?? []) as MembershipRow[];

          setRoles(loadedRoles);
          setMemberships(loadedMemberships);
          setClinicUsers(userDirectory);
          setSelectedRoles((prev) => {
            const next = { ...prev };
            for (const membership of loadedMemberships) {
              next[membership.id] = prev[membership.id] ?? membership.role_id;
            }
            return next;
          });
        }
      } else {
        setRoles([]);
        setMemberships([]);
        setClinicUsers([]);
      }

      if (canManageClinic) {
        const { data: clinicDataWithSender, error: clinicErrorWithSender } = await supabase
          .from("clinics")
          .select(`${CLINIC_BASE_SELECT}, ${CLINIC_NOTIFICATION_SENDER_SELECT}`)
          .eq("id", clinicId)
          .maybeSingle();

        let senderFieldsAvailable = true;
        let clinicData: ClinicSettingsRow | null = null;

        if (
          clinicErrorWithSender &&
          isMissingColumnError(clinicErrorWithSender, [...OPTIONAL_NOTIFICATION_SENDER_COLUMNS])
        ) {
          senderFieldsAvailable = false;

          const { data: clinicDataBase, error: clinicBaseError } = await supabase
            .from("clinics")
            .select(CLINIC_BASE_SELECT)
            .eq("id", clinicId)
            .maybeSingle();

          if (clinicBaseError) {
            errors.push("Falha ao carregar configurações da clínica.");
          } else if (clinicDataBase) {
            clinicData = withDefaultNotificationSenderFields(
              clinicDataBase as Partial<ClinicSettingsRow>
            );
          }
        } else if (clinicErrorWithSender) {
          errors.push("Falha ao carregar configurações da clínica.");
        } else if (clinicDataWithSender) {
          clinicData = withDefaultNotificationSenderFields(
            clinicDataWithSender as Partial<ClinicSettingsRow>
          );
        }

        setClinicSenderFieldsAvailable(senderFieldsAvailable);

        if (clinicData) {
          const mappedClinic = mapClinicRowToForm(clinicData, clinicName);
          if (!senderFieldsAvailable) {
            mappedClinic.notificationSenderMode = "clinic";
            mappedClinic.notificationSenderName = "";
            mappedClinic.notificationSenderEmail = "";
            mappedClinic.notificationReplyToEmail = "";
          }
          setClinicForm(mappedClinic);
          const appliedTheme = applyTheme(clinicData.theme_id ?? DEFAULT_THEME_ID);
          saveThemeToStorage(appliedTheme);
          setSelectedThemeId(appliedTheme);
        }
      } else {
        setClinicForm(createDefaultClinicForm(clinicName));
        setClinicSenderFieldsAvailable(false);
      }

      if (errors.length > 0) {
        setErrorMessage(errors.join(" "));
      }

      setLoading(false);
      setRefreshing(false);
    },
    [canManageClinic, canManageUsers, clinicId, clinicName, supabase]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    const fallbackTheme = initializeTheme();
    const appliedTheme = applyTheme(initialThemeId ?? fallbackTheme);
    saveThemeToStorage(appliedTheme);
    setSelectedThemeId(appliedTheme);
  }, [initialThemeId]);

  const activeThemeOption = useMemo(
    () => getThemeOption(selectedThemeId),
    [selectedThemeId]
  );

  const themeSelectOptions = useMemo(
    () => THEME_OPTIONS.map((themeOption) => ({ value: themeOption.id, label: themeOption.label })),
    []
  );

  const roleOptions = useMemo(
    () => buildRoleOptions(roles, { preserveRoleIds: memberships.map((membership) => membership.role_id) }),
    [memberships, roles]
  );

  const clinicUserDirectory = useMemo(
    () => createClinicUserDirectoryMap(clinicUsers),
    [clinicUsers]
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

  const pageMessages = [
    errorMessage ? { tone: "error" as const, text: errorMessage } : null,
    feedbackMessage ? { tone: "success" as const, text: feedbackMessage } : null
  ].filter((message): message is { tone: "error" | "success"; text: string } => Boolean(message));

  const passwordMessages = [
    passwordError ? { tone: "error" as const, text: passwordError } : null,
    passwordFeedback ? { tone: "success" as const, text: passwordFeedback } : null
  ].filter((message): message is { tone: "error" | "success"; text: string } => Boolean(message));

  function renderMembershipUser(row: MembershipRow) {
    const fallbackEmail = displayEmail(row);
    const fallbackName = row.invited_email
      ? resolveClinicUserDisplayName({ email: row.invited_email })
      : "Usuário da clínica";
    const name = formatClinicUserName(row.user_id, clinicUserDirectory, { fallbackName });
    const email = formatClinicUserEmail(row.user_id, clinicUserDirectory, { fallbackEmail });

    return (
      <div className={styles.userCell}>
        <strong>{name}</strong>
        <span>{email}</span>
      </div>
    );
  }

  async function handleSelectTheme(themeId: ThemeId) {
    if (!canManageClinic) {
      setErrorMessage("Sem permissão clinic.manage para alterar a identidade visual.");
      return;
    }

    if (!supabase) {
      setErrorMessage("Integração de dados não configurada. Verifique as variáveis de ambiente.");
      return;
    }

    setThemeFeedback(null);
    setErrorMessage(null);
    setThemeSaving(true);

    const previousThemeId = selectedThemeId;
    const appliedTheme = applyTheme(themeId);
    saveThemeToStorage(appliedTheme);
    setSelectedThemeId(appliedTheme);

    const { error } = await supabase
      .from("clinics")
      .update({ theme_id: appliedTheme })
      .eq("id", clinicId);

    setThemeSaving(false);

    if (error) {
      const restoredTheme = applyTheme(previousThemeId);
      saveThemeToStorage(restoredTheme);
      setSelectedThemeId(restoredTheme);
      setErrorMessage("Não foi possível salvar o tema da clínica.");
      return;
    }

    setThemeFeedback(`Tema ${getThemeOption(appliedTheme).label} salvo e sincronizado.`);
  }

  function handleResetTheme() {
    void handleSelectTheme(DEFAULT_THEME_ID);
  }

  async function updateMembership(
    membershipId: string,
    payload: MembershipUpdatePayload,
    successMessage: string
  ) {
    if (!canManageUsers || !supabase) return;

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
      setErrorMessage("Não foi possível atualizar o usuário. Tente novamente.");
      return;
    }

    setFeedbackMessage(successMessage);
    await loadData(true);
  }

  function getSelectedRoleId(membership: MembershipRow) {
    return selectedRoles[membership.id] ?? membership.role_id;
  }

  function getRoleData(membership: MembershipRow) {
    const role = firstRelationItem(membership.roles);
    if (!role) {
      return null;
    }

    return {
      ...role,
      name: getRoleDisplayName(role.code, role.name)
    };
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
      "Usuário aprovado com sucesso."
    );
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordFeedback(null);

    if (!supabase) {
      setPasswordError("Integração de dados não configurada. Verifique as variáveis de ambiente.");
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError("A nova senha deve ter pelo menos 8 caracteres.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("A confirmação da senha não confere.");
      return;
    }

    setPasswordLoading(true);

    const {
      data: { user },
      error: userError
    } = await supabase.auth.getUser();

    if (userError || !user?.email) {
      setPasswordLoading(false);
      setPasswordError("Não foi possível validar o usuário autenticado.");
      return;
    }

    const { error: checkPasswordError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword
    });

    if (checkPasswordError) {
      setPasswordLoading(false);
      setPasswordError("A senha atual informada está incorreta.");
      return;
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword
    });

    setPasswordLoading(false);

    if (updateError) {
      setPasswordError("Não foi possível alterar a senha. Tente novamente.");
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

  async function handleSaveClinic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);

    if (!canManageClinic) {
      setErrorMessage("Sem permissão clinic.manage para alterar dados da clínica.");
      return;
    }

    if (!supabase) {
      setErrorMessage("Integração de dados não configurada. Verifique as variáveis de ambiente.");
      return;
    }

    const normalizedName = clinicForm.name.trim();
    if (normalizedName.length < 3) {
      setErrorMessage("Informe o nome da clínica com pelo menos 3 caracteres.");
      return;
    }

    const validityDays = Number(clinicForm.defaultQuoteValidityDays);
    if (!Number.isInteger(validityDays) || validityDays < 1 || validityDays > 365) {
      setErrorMessage("Validade padrão deve ser um inteiro entre 1 e 365 dias.");
      return;
    }

    const clinicEmail = toNullableString(clinicForm.email);
    const senderEmail = toNullableString(clinicForm.notificationSenderEmail);
    const replyToEmail = toNullableString(clinicForm.notificationReplyToEmail);

    if (clinicSenderFieldsAvailable && clinicForm.notificationSenderMode === "clinic" && !clinicEmail) {
      setErrorMessage(
        "Para usar o e-mail comercial como remetente, preencha o e-mail comercial da clínica."
      );
      return;
    }

    if (clinicSenderFieldsAvailable && clinicForm.notificationSenderMode === "custom" && !senderEmail) {
      setErrorMessage("Informe o e-mail do remetente personalizado.");
      return;
    }

    setClinicSaving(true);

    const clinicPayload: Record<string, string | number | null> = {
      name: normalizedName,
      legal_name: toNullableString(clinicForm.legalName),
      tax_id: toNullableString(clinicForm.taxId),
      email: clinicEmail,
      phone: toNullableString(clinicForm.phone),
      website: toNullableString(clinicForm.website),
      whatsapp_phone: toNullableString(clinicForm.whatsappPhone),
      address_street: toNullableString(clinicForm.addressStreet),
      address_number: toNullableString(clinicForm.addressNumber),
      address_complement: toNullableString(clinicForm.addressComplement),
      address_district: toNullableString(clinicForm.addressDistrict),
      address_city: toNullableString(clinicForm.addressCity),
      address_state: toNullableString(clinicForm.addressState),
      address_zip: toNullableString(clinicForm.addressZip),
      logo_url: toNullableString(clinicForm.logoUrl),
      quote_terms: toNullableString(clinicForm.quoteTerms),
      quote_footer: toNullableString(clinicForm.quoteFooter),
      default_quote_validity_days: validityDays
    };

    if (clinicSenderFieldsAvailable) {
      clinicPayload.notification_sender_mode = clinicForm.notificationSenderMode;
      clinicPayload.notification_sender_name = toNullableString(clinicForm.notificationSenderName);
      clinicPayload.notification_sender_email = senderEmail;
      clinicPayload.notification_reply_to_email = replyToEmail;
    }

    const { error } = await supabase
      .from("clinics")
      .update(clinicPayload)
      .eq("id", clinicId);

    setClinicSaving(false);

    if (error) {
      setErrorMessage("Não foi possível salvar os dados da clínica.");
      return;
    }

    setFeedbackMessage("Dados da clínica salvos com sucesso.");
    await loadData(true);
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Configurações", "Sistema"]}
        title="Configurações do sistema"
        description={`Centralize acessos, identidade visual e dados operacionais da ${clinicName}.`}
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

      {pageMessages.length > 0 ? (
        <div className={styles.statusStack}>
          {pageMessages.map((message, index) => (
            <p
              key={`${message.tone}-${index}`}
              className={`${styles.statusMessage} ${
                message.tone === "error" ? styles.error : styles.success
              }`}
            >
              {message.text}
            </p>
          ))}
        </div>
      ) : null}

      {canManageUsers ? (
        <section className={styles.kpiGrid}>
          <article className={styles.kpiCard}>
            <span className={styles.kpiIcon} aria-hidden>
              <ShieldAlert size={15} />
            </span>
            <div className={styles.kpiContent}>
              <p className={styles.kpiLabel}>Solicitações pendentes</p>
              <p className={styles.kpiValue}>{pendingMemberships.length}</p>
              <p className={styles.kpiMeta}>Aguardando liberação administrativa.</p>
            </div>
          </article>
          <article className={styles.kpiCard}>
            <span className={styles.kpiIcon} aria-hidden>
              <UserCheck size={15} />
            </span>
            <div className={styles.kpiContent}>
              <p className={styles.kpiLabel}>Usuários ativos</p>
              <p className={styles.kpiValue}>{activeMemberships.length}</p>
              <p className={styles.kpiMeta}>Equipe com acesso liberado nesta unidade.</p>
            </div>
          </article>
          <article className={styles.kpiCard}>
            <span className={styles.kpiIcon} aria-hidden>
              <UserX size={15} />
            </span>
            <div className={styles.kpiContent}>
              <p className={styles.kpiLabel}>Acessos revogados</p>
              <p className={styles.kpiValue}>{revokedMemberships.length}</p>
              <p className={styles.kpiMeta}>Histórico disponível para reativação.</p>
            </div>
          </article>
        </section>
      ) : null}

      {canManageClinic ? (
        <Card className={styles.sectionCard}>
          <CardHeader
            title="Perfil da clínica"
            description="Organize dados institucionais, comunicação e padrões operacionais em um único fluxo."
          />
          <CardBody>
            <form className={styles.clinicForm} onSubmit={handleSaveClinic}>
              <section className={styles.formSection}>
                <div className={styles.formSectionHeader}>
                  <h4 className={styles.formSectionTitle}>Identificação e contato</h4>
                  <p className={styles.formSectionDescription}>
                    Dados públicos e canais principais usados em relatórios, PDFs e comunicações.
                  </p>
                </div>
                <div className={styles.sectionGrid}>
                  <Input
                    id="clinic-name"
                    label="Nome fantasia"
                    value={clinicForm.name}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, name: event.target.value }))
                    }
                    placeholder="Nome público da clínica"
                    required
                  />
                  <Input
                    id="clinic-legal-name"
                    label="Razão social"
                    value={clinicForm.legalName}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, legalName: event.target.value }))
                    }
                    placeholder="Razão social"
                  />
                  <Input
                    id="clinic-tax-id"
                    label="Documento fiscal"
                    mask="cpfCnpj"
                    value={clinicForm.taxId}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, taxId: event.target.value }))
                    }
                    placeholder="000.000.000-00 / 00.000.000/0000-00"
                  />
                  <Input
                    id="clinic-email"
                    type="email"
                    label="E-mail comercial"
                    value={clinicForm.email}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, email: event.target.value }))
                    }
                    placeholder="contato@clinica.com"
                  />
                  <Input
                    id="clinic-phone"
                    type="tel"
                    label="Telefone"
                    mask="phone"
                    value={clinicForm.phone}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, phone: event.target.value }))
                    }
                    placeholder="(00) 00000-0000"
                  />
                  <Input
                    id="clinic-whatsapp"
                    type="tel"
                    label="WhatsApp comercial"
                    mask="phone"
                    value={clinicForm.whatsappPhone}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, whatsappPhone: event.target.value }))
                    }
                    placeholder="(00) 00000-0000"
                  />
                  <Input
                    id="clinic-website"
                    label="Site"
                    value={clinicForm.website}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, website: event.target.value }))
                    }
                    placeholder="https://sua-clinica.com"
                  />
                  <Input
                    id="clinic-logo"
                    label="URL da logo"
                    value={clinicForm.logoUrl}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, logoUrl: event.target.value }))
                    }
                    placeholder="https://.../logo.png"
                  />
                </div>
              </section>

              <section className={styles.formSection}>
                <div className={styles.formSectionHeader}>
                  <h4 className={styles.formSectionTitle}>Comunicação por e-mail</h4>
                  <p className={styles.formSectionDescription}>
                    Defina qual identidade será usada no envio de orçamentos e notificações.
                  </p>
                </div>
                <div className={styles.sectionGrid}>
                  <Select
                    id="clinic-notification-sender-mode"
                    label="Remetente dos e-mails"
                    value={clinicForm.notificationSenderMode}
                    onChange={(event) =>
                      setClinicForm((prev) => ({
                        ...prev,
                        notificationSenderMode:
                          event.target.value === "custom" ? "custom" : "clinic"
                      }))
                    }
                    options={[
                      {
                        value: "clinic",
                        label: "Usar e-mail comercial da clínica"
                      },
                      {
                        value: "custom",
                        label: "Usar remetente personalizado"
                      }
                    ]}
                    helpText="Controla o endereço que aparece como remetente nos orçamentos e notificações por e-mail."
                    disabled={!clinicSenderFieldsAvailable}
                  />
                  <Input
                    id="clinic-notification-sender-name"
                    label="Nome exibido no remetente"
                    value={clinicForm.notificationSenderName}
                    onChange={(event) =>
                      setClinicForm((prev) => ({
                        ...prev,
                        notificationSenderName: event.target.value
                      }))
                    }
                    placeholder="Ex.: CoVet Unidade Centro"
                    helpText="Se ficar vazio, o sistema usa o nome da clínica."
                    disabled={!clinicSenderFieldsAvailable}
                  />
                  <Input
                    id="clinic-notification-sender-email"
                    type="email"
                    label="E-mail do remetente personalizado"
                    value={clinicForm.notificationSenderEmail}
                    onChange={(event) =>
                      setClinicForm((prev) => ({
                        ...prev,
                        notificationSenderEmail: event.target.value
                      }))
                    }
                    placeholder="financeiro@sua-clinica.com"
                    disabled={
                      !clinicSenderFieldsAvailable || clinicForm.notificationSenderMode !== "custom"
                    }
                    helpText="Preencha apenas se quiser usar um remetente diferente do e-mail comercial."
                  />
                  <Input
                    id="clinic-notification-reply-to"
                    type="email"
                    label="Responder para"
                    value={clinicForm.notificationReplyToEmail}
                    onChange={(event) =>
                      setClinicForm((prev) => ({
                        ...prev,
                        notificationReplyToEmail: event.target.value
                      }))
                    }
                    placeholder="contato@sua-clinica.com"
                    helpText="Opcional. Se ficar vazio, o sistema usa o e-mail comercial da clínica."
                    disabled={!clinicSenderFieldsAvailable}
                  />
                  {!clinicSenderFieldsAvailable ? (
                    <p className={`${styles.info} ${styles.statusMessage} ${styles.fullWidth}`}>
                      Remetente personalizado ainda não está disponível nesta base. O sistema segue
                      usando o e-mail comercial da clínica ou o remetente padrão do ambiente.
                    </p>
                  ) : null}
                </div>
              </section>

              <section className={styles.formSection}>
                <div className={styles.formSectionHeader}>
                  <h4 className={styles.formSectionTitle}>Endereço</h4>
                  <p className={styles.formSectionDescription}>
                    Endereço institucional utilizado em documentos e dados cadastrais.
                  </p>
                </div>
                <div className={styles.addressGrid}>
                  <div className={styles.spanTwo}>
                    <Input
                      id="clinic-address-street"
                      label="Rua"
                      value={clinicForm.addressStreet}
                      onChange={(event) =>
                        setClinicForm((prev) => ({ ...prev, addressStreet: event.target.value }))
                      }
                      placeholder="Logradouro"
                    />
                  </div>
                  <Input
                    id="clinic-address-number"
                    label="Número"
                    value={clinicForm.addressNumber}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, addressNumber: event.target.value }))
                    }
                    placeholder="Número"
                  />
                  <Input
                    id="clinic-address-complement"
                    label="Complemento"
                    value={clinicForm.addressComplement}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, addressComplement: event.target.value }))
                    }
                    placeholder="Sala, bloco, etc."
                  />
                  <Input
                    id="clinic-address-district"
                    label="Bairro"
                    value={clinicForm.addressDistrict}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, addressDistrict: event.target.value }))
                    }
                    placeholder="Bairro"
                  />
                  <div className={styles.spanTwo}>
                    <Input
                      id="clinic-address-city"
                      label="Cidade"
                      value={clinicForm.addressCity}
                      onChange={(event) =>
                        setClinicForm((prev) => ({ ...prev, addressCity: event.target.value }))
                      }
                      placeholder="Cidade"
                    />
                  </div>
                  <Input
                    id="clinic-address-state"
                    label="UF"
                    mask="state"
                    value={clinicForm.addressState}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, addressState: event.target.value }))
                    }
                    placeholder="AA"
                  />
                  <Input
                    id="clinic-address-zip"
                    label="CEP"
                    mask="zipCode"
                    value={clinicForm.addressZip}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, addressZip: event.target.value }))
                    }
                    placeholder="00000-000"
                  />
                </div>
              </section>

              <section className={styles.formSection}>
                <div className={styles.formSectionHeader}>
                  <h4 className={styles.formSectionTitle}>Orçamentos e rodapé</h4>
                  <p className={styles.formSectionDescription}>
                    Ajustes padrão usados nos documentos comerciais emitidos pela clínica.
                  </p>
                </div>
                <div className={styles.sectionGrid}>
                  <div className={styles.spanTwo}>
                    <Input
                      id="default-quote-validity"
                      type="number"
                      label="Validade padrão (dias)"
                      value={clinicForm.defaultQuoteValidityDays}
                      onChange={(event) =>
                        setClinicForm((prev) => ({
                          ...prev,
                          defaultQuoteValidityDays: event.target.value
                        }))
                      }
                      min={1}
                      max={365}
                    />
                  </div>
                  <Textarea
                    id="clinic-quote-terms"
                    label="Termos padrão do orçamento"
                    className={styles.fullWidth}
                    value={clinicForm.quoteTerms}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, quoteTerms: event.target.value }))
                    }
                    placeholder="Termos comerciais, regras de validade e observações."
                    rows={4}
                  />
                  <Textarea
                    id="clinic-quote-footer"
                    label="Rodapé padrão"
                    className={styles.fullWidth}
                    value={clinicForm.quoteFooter}
                    onChange={(event) =>
                      setClinicForm((prev) => ({ ...prev, quoteFooter: event.target.value }))
                    }
                    placeholder="Mensagem final do PDF."
                    rows={3}
                  />
                </div>
              </section>

              <div className={styles.formFooter}>
                <Button type="submit" disabled={clinicSaving || loading}>
                  {clinicSaving ? "Salvando..." : "Salvar dados da clínica"}
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      ) : null}

      {canManageClinic ? (
        <CollapsibleCardSection
          title="Tema da interface"
          description="Ajuste a paleta da clínica sem alterar a estrutura do sistema."
          storageKey="config.tema-interface"
          defaultCollapsed
          className={`${styles.sectionCard} ${styles.themeSection}`}
          bodyClassName={styles.themeSectionBody}
          actions={
            <div className={styles.themeSummary}>
              <span className={styles.themeSummarySwatches} aria-hidden>
                {activeThemeOption.swatches.map((color) => (
                  <span
                    key={`theme-summary-${color}`}
                    className={styles.themeSummarySwatch}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </span>
              <span className={styles.themeSummaryText}>{activeThemeOption.label}</span>
            </div>
          }
        >
          <div className={styles.themeCompactPanel}>
            {themeFeedback ? (
              <p className={`${styles.success} ${styles.statusMessage}`}>{themeFeedback}</p>
            ) : null}
            <div className={styles.themeMeta}>
              <p className={styles.themeMetaLabel}>
                <Palette size={13} /> Tema ativo
              </p>
              <p className={styles.themeMetaText}>{activeThemeOption.description}</p>
            </div>

            <div className={styles.themeCompactGrid}>
              <Select
                id="clinic-theme"
                label="Paleta da clínica"
                value={selectedThemeId}
                onChange={(event) => void handleSelectTheme(resolveThemeId(event.target.value))}
                options={themeSelectOptions}
                disabled={themeSaving || !canManageClinic}
              />

              <div className={styles.themePreviewCard}>
                <span className={styles.themePreviewLabel}>Paleta ativa</span>
                <span className={styles.themePreviewText}>{activeThemeOption.label}</span>
                <div className={styles.themePreviewMain}>
                  <span className={styles.themeSummarySwatches} aria-hidden>
                    {activeThemeOption.swatches.map((color) => (
                      <span
                        key={`theme-preview-${color}`}
                        className={styles.themePreviewSwatch}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </span>
                </div>
              </div>

              <div className={styles.themeActionsCompact}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleResetTheme}
                  disabled={selectedThemeId === DEFAULT_THEME_ID || themeSaving || !canManageClinic}
                >
                  {themeSaving ? "Salvando..." : "Restaurar padrão"}
                </Button>
              </div>
            </div>
          </div>
        </CollapsibleCardSection>
      ) : null}

      <Card className={styles.sectionCard}>
        <CardHeader
          title="Segurança de acesso"
          description="Atualize sua senha com um fluxo enxuto e sem sair do painel."
        />
        <CardBody>
          {passwordMessages.length > 0 ? (
            <div className={styles.statusStack}>
              {passwordMessages.map((message, index) => (
                <p
                  key={`${message.tone}-${index}`}
                  className={`${styles.statusMessage} ${
                    message.tone === "error" ? styles.error : styles.success
                  }`}
                >
                  {message.text}
                </p>
              ))}
            </div>
          ) : null}
          <form className={styles.passwordGrid} onSubmit={handleChangePassword}>
            <Input
              id="current-password"
              type="password"
              label="Senha atual"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              placeholder="Digite sua senha atual"
              allowPasswordToggle
              required
            />
            <Input
              id="new-password"
              type="password"
              label="Nova senha"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="Digite a nova senha"
              allowPasswordToggle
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
              allowPasswordToggle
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

      {canManageUsers ? (
        <>
          <CollapsibleCardSection
            title="Solicitações pendentes"
            description="Contas aguardando liberação do administrador."
            storageKey="config.usuarios-pendentes"
            className={styles.sectionCard}
          >
              <DataTable
                data={pendingMemberships}
                totalLabel={`${pendingMemberships.length} pendente(s)`}
                emptyMessage={
                  loading ? "Carregando solicitações..." : "Não há usuários pendentes."
                }
                columns={[
                  {
                    key: "invited_email",
                    header: "Usuário",
                    render: (row) => renderMembershipUser(row)
                  },
                  {
                    key: "roles",
                    header: "Perfil solicitado",
                    render: (row) => {
                      const role = getRoleData(row);
                      return role ? (
                        <Badge variant={getRoleVariant(role.code)}>{role.name}</Badge>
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
                    header: "Definir perfil",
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
                    header: "Ações",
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
          </CollapsibleCardSection>

          <CollapsibleCardSection
            title="Usuários ativos"
            description="Equipe com acesso liberado no sistema."
            storageKey="config.usuarios-ativos"
            className={styles.sectionCard}
          >
              <DataTable
                data={activeMemberships}
                totalLabel={`${activeMemberships.length} ativo(s)`}
                emptyMessage={loading ? "Carregando usuários..." : "Nenhum usuário ativo."}
                columns={[
                  {
                    key: "invited_email",
                    header: "Usuário",
                    render: (row) => renderMembershipUser(row)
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
                    header: "Perfil",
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
                    header: "Ações",
                    render: (row) => (
                      <div className={styles.actionsInline}>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => void saveRole(row)}
                          disabled={processingId === row.id || loading}
                        >
                          Salvar perfil
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => void revokeMembership(row)}
                          disabled={
                            row.user_id === currentUserId || processingId === row.id || loading
                          }
                        >
                          Revogar
                        </Button>
                      </div>
                    )
                  }
                ]}
              />
          </CollapsibleCardSection>

          <CollapsibleCardSection
            title="Usuários revogados"
            description="Histórico de contas desativadas que podem ser reabilitadas."
            storageKey="config.usuarios-revogados"
            className={styles.sectionCard}
          >
              <DataTable
                data={revokedMemberships}
                totalLabel={`${revokedMemberships.length} revogado(s)`}
                emptyMessage={
                  loading ? "Carregando revogados..." : "Nenhum usuário revogado encontrado."
                }
                columns={[
                  {
                    key: "invited_email",
                    header: "Usuário",
                    render: (row) => renderMembershipUser(row)
                  },
                  {
                    key: "role_id",
                    header: "Perfil",
                    render: (row) => {
                      const role = getRoleData(row);
                      return role ? (
                        <Badge variant={getRoleVariant(role.code)}>{role.name}</Badge>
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
                    header: "Ações",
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
          </CollapsibleCardSection>
        </>
      ) : null}
    </div>
  );
}


