"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RefreshCw, UserPlus } from "lucide-react";
import {
  FormEvent,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition
} from "react";
import { PageHeader } from "@/components/layout/page-header";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CollapsibleCardSection,
  DataTable,
  Drawer,
  Input,
  MobilePageActions,
  Select,
  Textarea
} from "@/components/ui";
import { loyaltyRuleAssignmentLabel, loyaltyRulePlaceholderLabel } from "@/lib/loyalty";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { useViewportMatch } from "@/lib/use-viewport-match";
import styles from "./clientes.module.css";

type CustomerStatusFilter = "todos" | "ativos" | "inativos";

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
  initialCustomers: CustomerRow[];
  initialLoyaltyRules: LoyaltyRuleRow[];
  initialSearchTerm: string;
  initialStatusFilter: CustomerStatusFilter;
  initialPage: number;
  totalPages: number;
  filteredTotal: number;
  summary: {
    totalCustomers: number;
    activeCustomers: number;
    inactiveCustomers: number;
  };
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
  canWriteCustomers,
  initialCustomers,
  initialLoyaltyRules,
  initialSearchTerm,
  initialStatusFilter,
  initialPage,
  totalPages,
  filteredTotal,
  summary
}: ClientesPanelProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [customers, setCustomers] = useState<CustomerRow[]>(initialCustomers);
  const [loyaltyRules, setLoyaltyRules] = useState<LoyaltyRuleRow[]>(initialLoyaltyRules);
  const [processingCustomerId, setProcessingCustomerId] = useState<string | null>(null);
  const [submittingCustomer, setSubmittingCustomer] = useState(false);
  const [searchTerm, setSearchTerm] = useState(initialSearchTerm);
  const [statusFilter, setStatusFilter] = useState<CustomerStatusFilter>(initialStatusFilter);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState("");
  const [customerDocument, setCustomerDocument] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");
  const [customerLoyaltyRuleId, setCustomerLoyaltyRuleId] = useState("");
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const customerFormRef = useRef<HTMLDivElement | null>(null);
  const isMobile = useViewportMatch(760);

  const deferredSearchTerm = useDeferredValue(searchTerm.trim());
  const hasActiveFilters = searchTerm.trim().length > 0 || statusFilter !== "todos";

  useEffect(() => {
    setCustomers(initialCustomers);
    setLoyaltyRules(initialLoyaltyRules);
  }, [initialCustomers, initialLoyaltyRules]);

  useEffect(() => {
    setSearchTerm(initialSearchTerm);
    setStatusFilter(initialStatusFilter);
  }, [initialSearchTerm, initialStatusFilter]);

  useEffect(() => {
    if (!isMobile) {
      setFiltersOpen(false);
    }
  }, [isMobile]);

  function resetCustomerForm() {
    setEditingCustomerId(null);
    setCustomerName("");
    setCustomerDocument("");
    setCustomerEmail("");
    setCustomerPhone("");
    setCustomerNotes("");
    setCustomerLoyaltyRuleId("");
  }

  const updateListing = useCallback(
    (updates: {
      q?: string | null;
      status?: CustomerStatusFilter | null;
      page?: number | null;
    }) => {
      const params = new URLSearchParams(searchParams.toString());

      if ("q" in updates) {
        const nextSearch = updates.q?.trim() ?? "";
        if (nextSearch) {
          params.set("q", nextSearch);
        } else {
          params.delete("q");
        }
      }

      if ("status" in updates) {
        if (updates.status && updates.status !== "todos") {
          params.set("status", updates.status);
        } else {
          params.delete("status");
        }
      }

      if ("page" in updates) {
        const nextPage = updates.page ?? 1;
        if (nextPage > 1) {
          params.set("page", String(nextPage));
        } else {
          params.delete("page");
        }
      }

      startTransition(() => {
        const query = params.toString();
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
      });
    },
    [pathname, router, searchParams]
  );

  useEffect(() => {
    const normalizedInitialSearch = initialSearchTerm.trim();

    if (
      deferredSearchTerm === normalizedInitialSearch &&
      statusFilter === initialStatusFilter
    ) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      updateListing({
        q: deferredSearchTerm || null,
        status: statusFilter,
        page: 1
      });
    }, 180);

    return () => window.clearTimeout(timeoutId);
  }, [
    deferredSearchTerm,
    initialSearchTerm,
    initialStatusFilter,
    statusFilter,
    updateListing
  ]);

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
      setErrorMessage("Seu perfil não possui permissão para criar clientes.");
      return;
    }

    if (!supabase) {
      setErrorMessage(
        "Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY."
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
          ? "Não foi possível atualizar o cliente. Confira os dados e tente novamente."
          : "Não foi possível criar o cliente. Confira os dados e tente novamente."
      );
      return;
    }

    if (editingCustomerId) {
      setCustomers((current) =>
        current.map((customer) =>
          customer.id === editingCustomerId
            ? {
                ...customer,
                ...payload
              }
            : customer
        )
      );
    }

    resetCustomerForm();
    setFeedbackMessage(
      editingCustomerId ? "Cliente atualizado com sucesso." : "Cliente cadastrado com sucesso."
    );

    startTransition(() => {
      router.refresh();
    });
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
      setErrorMessage("Não foi possível atualizar o status do cliente.");
      return;
    }

    setCustomers((current) =>
      current.map((item) =>
        item.id === customer.id
          ? {
              ...item,
              is_active: nextStatus,
              deleted_at: nextStatus ? null : new Date().toISOString()
            }
          : item
      )
    );
    setFeedbackMessage(
      nextStatus ? "Cliente reativado com sucesso." : "Cliente inativado com sucesso."
    );

    startTransition(() => {
      router.refresh();
    });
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
            onClick={() =>
              startTransition(() => {
                router.refresh();
              })
            }
            disabled={isPending}
          >
            <RefreshCw size={15} className={isPending ? styles.spin : undefined} /> Atualizar
          </Button>
        }
      />

      <MobilePageActions
        primaryAction={
          <Button
            type="button"
            onClick={() => customerFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            disabled={!canWriteCustomers}
          >
            <UserPlus size={15} /> {editingCustomerId ? "Editar cliente" : "Novo cliente"}
          </Button>
        }
        secondaryActions={[
          <Button
            key="refresh"
            type="button"
            variant="secondary"
            onClick={() =>
              startTransition(() => {
                router.refresh();
              })
            }
            disabled={isPending}
          >
            <RefreshCw size={15} className={isPending ? styles.spin : undefined} /> Atualizar
          </Button>,
          <Button key="filters" type="button" variant="secondary" onClick={() => setFiltersOpen(true)}>
            Filtros
          </Button>
        ]}
      />

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      {feedbackMessage ? <p className={styles.success}>{feedbackMessage}</p> : null}

      <section className={styles.kpiGrid}>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Clientes cadastrados</p>
          <p className={styles.kpiValue}>{summary.totalCustomers}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Clientes ativos</p>
          <p className={styles.kpiValue}>{summary.activeCustomers}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Clientes inativos</p>
          <p className={styles.kpiValue}>{summary.inactiveCustomers}</p>
        </article>
      </section>

      <div ref={customerFormRef}>
      <Card>
        <CardHeader
          title={editingCustomerId ? "Editar cliente" : "Novo cliente"}
          description={
            editingCustomerId
              ? "Atualize os dados cadastrais do tutor selecionado."
              : "Registre o tutor na base da clínica."
          }
        />
        <CardBody>
          <form className={styles.formCard} onSubmit={handleCreateCustomer}>
            <Input
              id="customer-name"
              label="Nome completo"
              helpText="Nome do tutor responsável. Use o nome civil para facilitar busca e documentos."
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              placeholder="Ex.: Ana Pereira"
              required
            />
            <Input
              id="customer-document"
              label="CPF"
              helpText="CPF do tutor para cadastro, faturamento e deduplicação."
              mask="cpf"
              value={customerDocument}
              onChange={(event) => setCustomerDocument(event.target.value)}
              placeholder="000.000.000-00"
            />
            <Input
              id="customer-phone"
              type="tel"
              label="Telefone"
              helpText="Contato principal para confirmações, lembretes e retorno da equipe."
              mask="phone"
              value={customerPhone}
              onChange={(event) => setCustomerPhone(event.target.value)}
              placeholder="(00) 00000-0000"
            />
            <Input
              id="customer-email"
              type="email"
              label="E-mail"
              helpText="Canal alternativo para envio de informações e histórico."
              value={customerEmail}
              onChange={(event) => setCustomerEmail(event.target.value)}
              placeholder="cliente@email.com"
            />
            {canManageLoyalty ? (
              <Select
                id="customer-loyalty-rule"
                label="Regra de fidelidade"
                helpText="Deixe vazio para usar a regra padrão da clínica ou escolha uma regra específica para este cliente."
                value={customerLoyaltyRuleId}
                onChange={(event) => setCustomerLoyaltyRuleId(event.target.value)}
                options={loyaltyRuleSelectOptions}
              />
            ) : null}
            <Textarea
              id="customer-notes"
              label="Observações"
              helpText="Preferências de atendimento, restrições de contato e contexto relevante."
              className={styles.textarea}
              value={customerNotes}
              onChange={(event) => setCustomerNotes(event.target.value)}
              placeholder="Informações adicionais do cliente"
              rows={3}
            />
            <div className={styles.formActions}>
              <Button type="submit" disabled={submittingCustomer || !canWriteCustomers || isPending}>
                <UserPlus size={15} />
                {submittingCustomer
                  ? "Salvando..."
                  : editingCustomerId
                    ? "Salvar alterações"
                    : "Criar cliente"}
              </Button>
              {editingCustomerId ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={resetCustomerForm}
                  disabled={submittingCustomer}
                >
                  Cancelar edição
                </Button>
              ) : null}
              {!canWriteCustomers ? (
                <span className={styles.muted}>Sem permissão `customers.write`</span>
              ) : null}
            </div>
          </form>
        </CardBody>
      </Card>
      </div>

      <CollapsibleCardSection
        title="Base de clientes"
        description="Use busca, filtros e paginação para manter a consulta rápida mesmo com volume alto."
        storageKey="clientes.base"
      >
        {isMobile ? (
          <div className={styles.mobileFilterSummary}>
            <div className={styles.mobileFilterChips}>
              {searchTerm.trim() ? <Badge variant="gray">{`Busca: ${searchTerm.trim()}`}</Badge> : null}
              {statusFilter !== "todos" ? <Badge variant="gray">{`Status: ${statusFilter}`}</Badge> : null}
              {!hasActiveFilters ? <Badge variant="gray">Sem filtros ativos</Badge> : null}
            </div>
            <Button type="button" variant="secondary" onClick={() => setFiltersOpen(true)}>
              Abrir filtros
            </Button>
          </div>
        ) : null}
        {!isMobile ? <div className={styles.filtersGrid}>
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
            onChange={(event) => setStatusFilter(event.target.value as CustomerStatusFilter)}
            options={[
              { value: "todos", label: "Todos" },
              { value: "ativos", label: "Ativos" },
              { value: "inativos", label: "Inativos" }
            ]}
          />
        </div> : null}

        <Drawer
          open={filtersOpen}
          title="Filtros"
          subtitle="Busque rapidamente por nome, CPF, telefone ou e-mail."
          onClose={() => setFiltersOpen(false)}
          mobilePresentation="sheet"
          footer={
            <>
              <Button type="button" variant="ghost" onClick={() => setFiltersOpen(false)}>
                Fechar
              </Button>
              {hasActiveFilters ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setSearchTerm("");
                    setStatusFilter("todos");
                    setFiltersOpen(false);
                  }}
                >
                  Limpar filtros
                </Button>
              ) : null}
            </>
          }
        >
          <div className={styles.mobileFilterSummary}>
            <Input
              id="customers-search-mobile"
              label="Buscar cliente"
              helpText="Filtre por nome, telefone, e-mail ou CPF."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Nome, telefone, e-mail ou CPF"
            />
            <Select
              id="customers-status-mobile"
              label="Status"
              helpText="Mostra todos os clientes ou somente ativos/inativos."
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as CustomerStatusFilter)}
              options={[
                { value: "todos", label: "Todos" },
                { value: "ativos", label: "Ativos" },
                { value: "inativos", label: "Inativos" }
              ]}
            />
          </div>
        </Drawer>

        <DataTable
          data={customers}
          totalLabel={`Mostrando ${customers.length} de ${filteredTotal} cliente(s)`}
          emptyMessage={isPending ? "Atualizando clientes..." : "Nenhum cliente encontrado."}
          page={initialPage}
          totalPages={totalPages}
          onPreviousPage={
            initialPage > 1 ? () => updateListing({ page: initialPage - 1 }) : undefined
          }
          onNextPage={
            initialPage < totalPages ? () => updateListing({ page: initialPage + 1 }) : undefined
          }
          mobileLayout={{
            title: (row) => row.full_name,
            subtitle: (row) => customerContactLabel(row),
            badges: (row) => <Badge variant={statusVariant(row.is_active)}>{statusLabel(row.is_active)}</Badge>,
            fields: [
              { label: "CPF", render: (row) => row.document || "-", hideIfEmpty: false },
              ...(canManageLoyalty
                ? [
                    {
                      label: "Fidelidade",
                      render: (row: CustomerRow) =>
                        loyaltyRuleAssignmentLabel(row.loyalty_rule_id, loyaltyRules),
                      hideIfEmpty: false
                    }
                  ]
                : []),
              { label: "Criado em", render: (row) => formatDateTime(row.created_at), hideIfEmpty: false }
            ],
            actions: (row) => (
              <div className={styles.actionsInline}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleStartEditCustomer(row)}
                  disabled={!canWriteCustomers || processingCustomerId === row.id || isPending}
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
                  disabled={!canWriteCustomers || processingCustomerId === row.id || isPending}
                >
                  {row.is_active ? "Inativar" : "Reativar"}
                </Button>
              </div>
            )
          }}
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
              header: "Ações",
              render: (row) => (
                <div className={styles.actionsInline}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleStartEditCustomer(row)}
                    disabled={!canWriteCustomers || processingCustomerId === row.id || isPending}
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
                    disabled={!canWriteCustomers || processingCustomerId === row.id || isPending}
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
