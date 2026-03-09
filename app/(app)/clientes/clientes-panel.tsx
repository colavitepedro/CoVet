"use client";

import Link from "next/link";
import { RefreshCw, UserPlus } from "lucide-react";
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
import { loyaltyRuleAssignmentLabel, loyaltyRulePlaceholderLabel } from "@/lib/loyalty";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./clientes.module.css";

interface LoyaltyRuleRow {
  id: string;
  name: string;
  is_active: boolean;
  is_default: boolean;
}

interface CustomerRow {
  id: string;
  full_name: string;
  document: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  loyalty_rule_id: string | null;
  is_active: boolean;
  created_at: string;
  deleted_at: string | null;
}

interface ClientesPanelProps {
  clinicId: string;
  clinicName: string;
  currentUserId: string;
  canManageLoyalty: boolean;
  canWriteCustomers: boolean;
}

function formatDateTime(value: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(parsed);
}

function statusVariant(isActive: boolean) {
  return isActive ? "green" : "red";
}

function statusLabel(isActive: boolean) {
  return isActive ? "Ativo" : "Inativo";
}

function customerContactLabel(customer: CustomerRow) {
  const contact = customer.phone ?? customer.email;
  if (!contact) return "Sem contato";
  return contact;
}

export function ClientesPanel({
  clinicId,
  clinicName,
  currentUserId,
  canManageLoyalty,
  canWriteCustomers
}: ClientesPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loyaltyRules, setLoyaltyRules] = useState<LoyaltyRuleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingCustomerId, setProcessingCustomerId] = useState<string | null>(null);
  const [submittingCustomer, setSubmittingCustomer] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState("");
  const [customerDocument, setCustomerDocument] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");
  const [customerLoyaltyRuleId, setCustomerLoyaltyRuleId] = useState("");
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);

  function resetCustomerForm() {
    setEditingCustomerId(null);
    setCustomerName("");
    setCustomerDocument("");
    setCustomerEmail("");
    setCustomerPhone("");
    setCustomerNotes("");
    setCustomerLoyaltyRuleId("");
  }

  const loadData = useCallback(
    async (showRefreshState: boolean) => {
      if (!supabase) {
        setErrorMessage(
          "Supabase nao configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY."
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

      const [customersResult, loyaltyRulesResult] = await Promise.all([
        supabase
          .from("customers")
          .select(
            "id, full_name, document, email, phone, notes, loyalty_rule_id, is_active, created_at, deleted_at"
          )
          .eq("clinic_id", clinicId)
          .order("created_at", { ascending: false })
          .limit(500),
        canManageLoyalty
          ? supabase
              .from("loyalty_rules")
              .select("id, name, is_active, is_default")
              .eq("clinic_id", clinicId)
              .order("is_default", { ascending: false })
              .order("name", { ascending: true })
          : Promise.resolve({ data: [] as LoyaltyRuleRow[], error: null })
      ]);

      if (customersResult.error) {
        setCustomers([]);
        setErrorMessage(
          "Nao foi possivel carregar os clientes. Verifique se voce possui permissao para visualizar clientes."
        );
        setLoading(false);
        setRefreshing(false);
        return;
      }

      setCustomers((customersResult.data ?? []) as CustomerRow[]);
      setLoyaltyRules((loyaltyRulesResult.data ?? []) as LoyaltyRuleRow[]);
      setLoading(false);
      setRefreshing(false);
    },
    [canManageLoyalty, clinicId, supabase]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const filteredCustomers = useMemo(() => {
    const normalizedTerm = searchTerm.trim().toLowerCase();
    return customers.filter((customer) => {
      const statusMatches =
        statusFilter === "todos" ||
        (statusFilter === "ativos" && customer.is_active) ||
        (statusFilter === "inativos" && !customer.is_active);

      if (!statusMatches) return false;
      if (!normalizedTerm) return true;

      const haystack = [
        customer.full_name,
        customer.document ?? "",
        customer.email ?? "",
        customer.phone ?? ""
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedTerm);
    });
  }, [customers, searchTerm, statusFilter]);

  const activeCustomers = useMemo(
    () => customers.filter((customer) => customer.is_active).length,
    [customers]
  );

  const loyaltyRuleSelectOptions = useMemo(
    () => [
      {
        value: "",
        label: loyaltyRulePlaceholderLabel(loyaltyRules)
      },
      ...loyaltyRules.map((rule) => ({
        value: rule.id,
        label: rule.is_active ? rule.name : `${rule.name} (inativa)`
      }))
    ],
    [loyaltyRules]
  );

  function handleStartEditCustomer(customer: CustomerRow) {
    if (!canWriteCustomers) return;
    setEditingCustomerId(customer.id);
    setCustomerName(customer.full_name);
    setCustomerDocument(customer.document ?? "");
    setCustomerEmail(customer.email ?? "");
    setCustomerPhone(customer.phone ?? "");
    setCustomerNotes(customer.notes ?? "");
    setCustomerLoyaltyRuleId(customer.loyalty_rule_id ?? "");
  }

  async function handleCreateCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);

    if (!canWriteCustomers) {
      setErrorMessage("Seu perfil nao possui permissao para criar clientes.");
      return;
    }

    if (!supabase) {
      setErrorMessage(
        "Supabase nao configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    const fullName = customerName.trim();
    if (fullName.length < 3) {
      setErrorMessage("Informe o nome completo do cliente com pelo menos 3 caracteres.");
      return;
    }

    setSubmittingCustomer(true);
    const payload = {
      full_name: fullName,
      document: customerDocument.trim() || null,
      email: customerEmail.trim().toLowerCase() || null,
      phone: customerPhone.trim() || null,
      notes: customerNotes.trim() || null,
      loyalty_rule_id: canManageLoyalty ? customerLoyaltyRuleId || null : null
    };

    let error: { message?: string } | null = null;
    if (editingCustomerId) {
      const result = await supabase
        .from("customers")
        .update(payload)
        .eq("clinic_id", clinicId)
        .eq("id", editingCustomerId);
      error = result.error;
    } else {
      const result = await supabase.from("customers").insert({
        clinic_id: clinicId,
        created_by: currentUserId,
        ...payload
      });
      error = result.error;
    }

    setSubmittingCustomer(false);

    if (error) {
      setErrorMessage(
        editingCustomerId
          ? "Nao foi possivel atualizar o cliente. Confira os dados e tente novamente."
          : "Nao foi possivel criar o cliente. Confira os dados e tente novamente."
      );
      return;
    }

    resetCustomerForm();
    setFeedbackMessage(
      editingCustomerId ? "Cliente atualizado com sucesso." : "Cliente cadastrado com sucesso."
    );
    await loadData(true);
  }

  async function toggleCustomerStatus(customer: CustomerRow) {
    if (!canWriteCustomers || !supabase) return;

    const nextStatus = !customer.is_active;
    setProcessingCustomerId(customer.id);
    setErrorMessage(null);
    setFeedbackMessage(null);

    const { error } = await supabase
      .from("customers")
      .update({
        is_active: nextStatus,
        deleted_at: nextStatus ? null : new Date().toISOString()
      })
      .eq("clinic_id", clinicId)
      .eq("id", customer.id);

    setProcessingCustomerId(null);

    if (error) {
      setErrorMessage("Nao foi possivel atualizar o status do cliente.");
      return;
    }

    setFeedbackMessage(
      nextStatus ? "Cliente reativado com sucesso." : "Cliente inativado com sucesso."
    );
    await loadData(true);
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Cadastros", "Clientes"]}
        title="Clientes"
        description={`Cadastro de clientes (tutores) da ${clinicName}.`}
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

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      {feedbackMessage ? <p className={styles.success}>{feedbackMessage}</p> : null}

      <section className={styles.kpiGrid}>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Clientes cadastrados</p>
          <p className={styles.kpiValue}>{customers.length}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Clientes ativos</p>
          <p className={styles.kpiValue}>{activeCustomers}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Clientes inativos</p>
          <p className={styles.kpiValue}>{customers.length - activeCustomers}</p>
        </article>
      </section>

      <Card>
        <CardHeader
          title={editingCustomerId ? "Editar cliente" : "Novo cliente"}
          description={
            editingCustomerId
              ? "Atualize os dados cadastrais do tutor selecionado."
              : "Registre o tutor na base da clinica."
          }
        />
        <CardBody>
          <form className={styles.formCard} onSubmit={handleCreateCustomer}>
            <Input
              id="customer-name"
              label="Nome completo"
              helpText="Nome do tutor responsavel. Use o nome civil para facilitar busca e documentos."
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              placeholder="Ex.: Ana Pereira"
              required
            />
            <Input
              id="customer-document"
              label="CPF"
              helpText="CPF do tutor para cadastro, faturamento e deduplicacao."
              mask="cpf"
              value={customerDocument}
              onChange={(event) => setCustomerDocument(event.target.value)}
              placeholder="000.000.000-00"
            />
            <Input
              id="customer-phone"
              type="tel"
              label="Telefone"
              helpText="Contato principal para confirmacoes, lembretes e retorno da equipe."
              mask="phone"
              value={customerPhone}
              onChange={(event) => setCustomerPhone(event.target.value)}
              placeholder="(00) 00000-0000"
            />
            <Input
              id="customer-email"
              type="email"
              label="E-mail"
              helpText="Canal alternativo de contato para envio de informacoes e historico."
              value={customerEmail}
              onChange={(event) => setCustomerEmail(event.target.value)}
              placeholder="cliente@email.com"
            />
            {canManageLoyalty ? (
              <Select
                id="customer-loyalty-rule"
                label="Regra de fidelidade"
                helpText="Deixe vazio para usar a regra padrao da clinica ou escolha uma regra especifica para este cliente."
                value={customerLoyaltyRuleId}
                onChange={(event) => setCustomerLoyaltyRuleId(event.target.value)}
                options={loyaltyRuleSelectOptions}
              />
            ) : null}
            <Textarea
              id="customer-notes"
              label="Observacoes"
              helpText="Preferencias de atendimento, restricoes de contato e contexto relevante."
              className={styles.textarea}
              value={customerNotes}
              onChange={(event) => setCustomerNotes(event.target.value)}
              placeholder="Informacoes adicionais do cliente"
              rows={3}
            />
            <div className={styles.formActions}>
              <Button type="submit" disabled={submittingCustomer || !canWriteCustomers || loading}>
                <UserPlus size={15} />
                {submittingCustomer
                  ? "Salvando..."
                  : editingCustomerId
                    ? "Salvar alteracoes"
                    : "Criar cliente"}
              </Button>
              {editingCustomerId ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={resetCustomerForm}
                  disabled={submittingCustomer}
                >
                  Cancelar edicao
                </Button>
              ) : null}
              {!canWriteCustomers ? (
                <span className={styles.muted}>Sem permissao `customers.write`</span>
              ) : null}
            </div>
          </form>
        </CardBody>
      </Card>

      <CollapsibleCardSection
        title="Base de clientes"
        description="Use filtros para localizar e manter o status cadastral."
        storageKey="clientes.base"
      >
        <div className={styles.filtersGrid}>
          <Input
            id="customers-search"
            label="Buscar cliente"
            helpText="Filtre por nome, telefone, e-mail ou CPF."
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Nome, telefone, e-mail ou CPF"
          />
          <Select
            id="customers-status"
            label="Status"
            helpText="Mostra todos os clientes ou somente ativos/inativos."
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            options={[
              { value: "todos", label: "Todos" },
              { value: "ativos", label: "Ativos" },
              { value: "inativos", label: "Inativos" }
            ]}
          />
        </div>

        <DataTable
          data={filteredCustomers}
          totalLabel={`${filteredCustomers.length} cliente(s) listado(s)`}
          emptyMessage={loading ? "Carregando clientes..." : "Nenhum cliente encontrado."}
          columns={[
            {
              key: "full_name",
              header: "Cliente",
              render: (row) => (
                <div className={styles.entityCell}>
                  <strong>{row.full_name}</strong>
                  <span>{customerContactLabel(row)}</span>
                </div>
              )
            },
            {
              key: "document",
              header: "CPF",
              render: (row) => row.document || "-"
            },
            ...(canManageLoyalty
              ? [
                  {
                    key: "loyalty_rule_id" as const,
                    header: "Fidelidade",
                    render: (row: CustomerRow) =>
                      loyaltyRuleAssignmentLabel(row.loyalty_rule_id, loyaltyRules)
                  }
                ]
              : []),
            {
              key: "is_active",
              header: "Status",
              render: (row) => (
                <Badge variant={statusVariant(row.is_active)}>{statusLabel(row.is_active)}</Badge>
              )
            },
            {
              key: "created_at",
              header: "Criado em",
              render: (row) => formatDateTime(row.created_at)
            },
            {
              key: "id",
              header: "Acoes",
              render: (row) => (
                <div className={styles.actionsInline}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleStartEditCustomer(row)}
                    disabled={!canWriteCustomers || processingCustomerId === row.id || loading}
                  >
                    Editar
                  </Button>
                  <Link href={`/clientes/${row.id}`} className="ui-button secondary sm">
                    Ver perfil
                  </Link>
                  <Button
                    type="button"
                    variant={row.is_active ? "danger" : "secondary"}
                    size="sm"
                    onClick={() => void toggleCustomerStatus(row)}
                    disabled={!canWriteCustomers || processingCustomerId === row.id || loading}
                  >
                    {row.is_active ? "Inativar" : "Reativar"}
                  </Button>
                </div>
              )
            }
          ]}
        />
      </CollapsibleCardSection>
    </div>
  );
}