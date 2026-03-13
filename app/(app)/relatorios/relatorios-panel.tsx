"use client";

import { Download, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CollapsibleCardSection,
  DataTable,
  EmptyState,
  Input,
  Select,
  Tabs
} from "@/components/ui";
import {
  createClinicUserDirectoryMap,
  formatClinicUserName,
  listClinicUserDirectory,
  type ClinicUserDirectoryEntry
} from "@/lib/clinic-users";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./relatorios.module.css";

type SupabaseRelation<T> = T | T[] | null;
type ReportTab = "agenda" | "comercial" | "estoque" | "auditoria";
type AppointmentStatus = "scheduled" | "in_progress" | "completed" | "cancelled";
type AppointmentType = "consultation" | "vaccine" | "exam" | "surgery" | "grooming";
type QuoteStatus = "draft" | "sent" | "approved" | "rejected" | "converted";
type MovementType = "in" | "out" | "adjustment_plus" | "adjustment_minus";

interface AppointmentReportRow {
  id: string;
  appointment_type: AppointmentType;
  status: AppointmentStatus;
  scheduled_start: string;
  scheduled_end: string;
  professional_id: string | null;
  customers: SupabaseRelation<{ full_name: string }>;
  pets: SupabaseRelation<{ name: string }>;
}

interface QuoteReportRow {
  id: string;
  quote_number: number | null;
  status: QuoteStatus;
  total: number | string | null;
  created_at: string;
  converted_at: string | null;
  customers: SupabaseRelation<{ full_name: string }>;
  pets: SupabaseRelation<{ name: string }>;
}

interface StockReportRow {
  id: string;
  movement_type: MovementType;
  quantity: number | string;
  unit_cost: number | string | null;
  reason: string | null;
  created_at: string;
  catalog_items: SupabaseRelation<{ name: string; kind: "product" | "service" }>;
}

interface AuditEventRow {
  id: string;
  event_type: string;
  entity_type: string;
  entity_id: string | null;
  actor_user_id: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
}

interface RelatoriosPanelProps {
  clinicId: string;
  clinicName: string;
  canReadAgenda: boolean;
  canReadQuotes: boolean;
  canReadStock: boolean;
  canReadAudit: boolean;
  initialStartDate: string;
  initialEndDate: string;
  initialAppointments: AppointmentReportRow[];
  initialQuotes: QuoteReportRow[];
  initialMovements: StockReportRow[];
  initialAuditEvents: AuditEventRow[];
  initialClinicUsers: ClinicUserDirectoryEntry[];
  initialErrorMessage?: string | null;
}

function toNumber(value: number | string | null | undefined) {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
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

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  }).format(value);
}

function appointmentTypeLabel(value: AppointmentType) {
  if (value === "consultation") return "Consulta";
  if (value === "vaccine") return "Vacina";
  if (value === "exam") return "Exame";
  if (value === "surgery") return "Cirurgia";
  return "Banho e tosa";
}

function appointmentStatusLabel(value: AppointmentStatus) {
  if (value === "scheduled") return "Agendado";
  if (value === "in_progress") return "Em andamento";
  if (value === "completed") return "Concluído";
  return "Cancelado";
}

function appointmentStatusVariant(value: AppointmentStatus) {
  if (value === "scheduled") return "blue";
  if (value === "in_progress") return "orange";
  if (value === "completed") return "green";
  return "red";
}

function quoteStatusLabel(value: QuoteStatus) {
  if (value === "draft") return "Rascunho";
  if (value === "sent") return "Enviado";
  if (value === "approved") return "Aceito";
  if (value === "rejected") return "Rejeitado";
  return "Convertido";
}

function quoteStatusVariant(value: QuoteStatus) {
  if (value === "draft") return "gray";
  if (value === "sent") return "blue";
  if (value === "approved") return "green";
  if (value === "rejected") return "red";
  return "green";
}

function movementTypeLabel(value: MovementType) {
  if (value === "in") return "Entrada";
  if (value === "out") return "Saída";
  if (value === "adjustment_plus") return "Ajuste +";
  return "Ajuste -";
}

function movementTypeVariant(value: MovementType) {
  if (value === "in" || value === "adjustment_plus") return "green";
  if (value === "out") return "orange";
  return "red";
}

function auditEventLabel(value: string) {
  if (value === "quote.created") return "Orçamento criado";
  if (value === "quote.updated") return "Orçamento atualizado";
  if (value === "quote.status_changed") return "Status do orçamento";
  if (value === "quote_item.created") return "Item adicionado";
  if (value === "quote_item.updated") return "Item atualizado";
  if (value === "quote_item.deleted") return "Item removido";
  if (value === "quote_share.created") return "Compartilhamento criado";
  if (value === "membership.status_changed") return "Status de acesso";
  if (value === "membership.role_changed") return "Papel de acesso";
  if (value === "catalog_item.status_changed") return "Status de catálogo";
  return value;
}

function payloadSummary(payload: Record<string, unknown> | null) {
  if (!payload) return "-";
  const keys = Object.keys(payload);
  if (keys.length === 0) return "-";
  return keys.slice(0, 4).join(", ");
}

function escapeCsv(value: string) {
  const escaped = value.replace(/"/g, "\"\"");
  return `"${escaped}"`;
}

function downloadCsv(filename: string, rows: string[][]) {
  const content = rows.map((line) => line.map((cell) => escapeCsv(cell)).join(",")).join("\n");
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function RelatoriosPanel({
  clinicId,
  clinicName,
  canReadAgenda,
  canReadQuotes,
  canReadStock,
  canReadAudit,
  initialStartDate,
  initialEndDate,
  initialAppointments,
  initialQuotes,
  initialMovements,
  initialAuditEvents,
  initialClinicUsers,
  initialErrorMessage = null
}: RelatoriosPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [activeTab, setActiveTab] = useState<ReportTab>("agenda");
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [appointments, setAppointments] = useState<AppointmentReportRow[]>(initialAppointments);
  const [quotes, setQuotes] = useState<QuoteReportRow[]>(initialQuotes);
  const [movements, setMovements] = useState<StockReportRow[]>(initialMovements);
  const [auditEvents, setAuditEvents] = useState<AuditEventRow[]>(initialAuditEvents);
  const [clinicUsers, setClinicUsers] = useState<ClinicUserDirectoryEntry[]>(initialClinicUsers);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialErrorMessage);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [initialLoadSkipped, setInitialLoadSkipped] = useState(false);

  const reportTabOptions = useMemo(() => {
    const baseOptions: Array<{ value: ReportTab; label: string }> = [
      { value: "agenda", label: "Agenda" },
      { value: "comercial", label: "Comercial" },
      { value: "estoque", label: "Estoque" }
    ];

    if (canReadAudit) {
      baseOptions.push({ value: "auditoria", label: "Auditoria" });
    }

    return baseOptions;
  }, [canReadAudit]);

  useEffect(() => {
    setStatusFilter("all");
    setSearchTerm("");
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === "auditoria" && !canReadAudit) {
      setActiveTab("agenda");
    }
  }, [activeTab, canReadAudit]);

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

      if (startDate > endDate) {
        setErrorMessage("Período inválido: data inicial maior que data final.");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (showRefreshState) setRefreshing(true);
      else setLoading(true);
      setErrorMessage(null);

      const rangeStart = `${startDate}T00:00:00`;
      const rangeEnd = `${endDate}T23:59:59.999`;

      const appointmentsPromise = canReadAgenda
        ? supabase
            .from("appointments")
            .select(
              "id, appointment_type, status, scheduled_start, scheduled_end, professional_id, customers(full_name), pets!appointments_pet_clinic_fk(name)"
            )
            .eq("clinic_id", clinicId)
            .gte("scheduled_start", rangeStart)
            .lte("scheduled_start", rangeEnd)
            .order("scheduled_start", { ascending: false })
            .limit(2000)
        : Promise.resolve({ data: [] as AppointmentReportRow[], error: null });

      const quotesPromise = canReadQuotes
        ? supabase
            .from("quotes")
            .select("id, quote_number, status, total, created_at, converted_at, customers(full_name), pets!quotes_pet_clinic_fk(name)")
            .eq("clinic_id", clinicId)
            .gte("created_at", rangeStart)
            .lte("created_at", rangeEnd)
            .order("created_at", { ascending: false })
            .limit(2000)
        : Promise.resolve({ data: [] as QuoteReportRow[], error: null });

      const stockPromise = canReadStock
        ? supabase
            .from("stock_movements")
            .select("id, movement_type, quantity, unit_cost, reason, created_at, catalog_items(name, kind)")
            .eq("clinic_id", clinicId)
            .gte("created_at", rangeStart)
            .lte("created_at", rangeEnd)
            .order("created_at", { ascending: false })
            .limit(2000)
        : Promise.resolve({ data: [] as StockReportRow[], error: null });

      const auditPromise = canReadAudit
        ? supabase
            .from("audit_events")
            .select("id, event_type, entity_type, entity_id, actor_user_id, payload, created_at")
            .eq("clinic_id", clinicId)
            .gte("created_at", rangeStart)
            .lte("created_at", rangeEnd)
            .order("created_at", { ascending: false })
            .limit(2000)
        : Promise.resolve({ data: [] as AuditEventRow[], error: null });

      const auditUsersPromise = canReadAudit
        ? listClinicUserDirectory(supabase, clinicId)
        : Promise.resolve([] as ClinicUserDirectoryEntry[]);

      const [appointmentsResult, quotesResult, stockResult, auditResult, auditUsers] = await Promise.all([
        appointmentsPromise,
        quotesPromise,
        stockPromise,
        auditPromise,
        auditUsersPromise
      ]);

      if (appointmentsResult.error || quotesResult.error || stockResult.error || auditResult.error) {
        setErrorMessage("Parte dos datasets não pode ser carregada. Revise as permissões.");
      }

      setAppointments((appointmentsResult.data ?? []) as AppointmentReportRow[]);
      setQuotes((quotesResult.data ?? []) as QuoteReportRow[]);
      setMovements((stockResult.data ?? []) as StockReportRow[]);
      setAuditEvents((auditResult.data ?? []) as AuditEventRow[]);
      setClinicUsers(auditUsers);

      setLoading(false);
      setRefreshing(false);
    },
    [canReadAgenda, canReadAudit, canReadQuotes, canReadStock, clinicId, endDate, startDate, supabase]
  );

  useEffect(() => {
    if (!initialLoadSkipped) {
      setInitialLoadSkipped(true);
      return;
    }

    void loadData(false);
  }, [initialLoadSkipped, loadData]);

  const clinicUserDirectory = useMemo(
    () => createClinicUserDirectoryMap(clinicUsers),
    [clinicUsers]
  );

  const filteredAppointments = useMemo(() => {
    const normalizedTerm = searchTerm.trim().toLowerCase();
    return appointments.filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (!normalizedTerm) return true;

      const customer = firstRelationItem(row.customers)?.full_name ?? "";
      const pet = firstRelationItem(row.pets)?.name ?? "";
      const haystack = [customer, pet, appointmentTypeLabel(row.appointment_type)]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedTerm);
    });
  }, [appointments, searchTerm, statusFilter]);

  const filteredQuotes = useMemo(() => {
    const normalizedTerm = searchTerm.trim().toLowerCase();
    return quotes.filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (!normalizedTerm) return true;

      const customer = firstRelationItem(row.customers)?.full_name ?? "";
      const pet = firstRelationItem(row.pets)?.name ?? "";
      const quoteNumber = row.quote_number ? `#${row.quote_number}` : row.id.slice(0, 8);
      const haystack = [customer, pet, quoteNumber, quoteStatusLabel(row.status)].join(" ").toLowerCase();
      return haystack.includes(normalizedTerm);
    });
  }, [quotes, searchTerm, statusFilter]);

  const filteredMovements = useMemo(() => {
    const normalizedTerm = searchTerm.trim().toLowerCase();
    return movements.filter((row) => {
      if (statusFilter !== "all" && row.movement_type !== statusFilter) return false;
      if (!normalizedTerm) return true;

      const item = firstRelationItem(row.catalog_items)?.name ?? "";
      const reason = row.reason ?? "";
      const haystack = [item, reason, movementTypeLabel(row.movement_type)].join(" ").toLowerCase();
      return haystack.includes(normalizedTerm);
    });
  }, [movements, searchTerm, statusFilter]);

  const filteredAuditEvents = useMemo(() => {
    const normalizedTerm = searchTerm.trim().toLowerCase();
    return auditEvents.filter((row) => {
      if (statusFilter !== "all" && row.event_type !== statusFilter) return false;
      if (!normalizedTerm) return true;

      const actor = formatClinicUserName(row.actor_user_id, clinicUserDirectory);
      const entity = row.entity_type ?? "";
      const eventType = row.event_type ?? "";
      const payloadKeys = payloadSummary(row.payload);
      const haystack = [actor, entity, eventType, payloadKeys].join(" ").toLowerCase();
      return haystack.includes(normalizedTerm);
    });
  }, [auditEvents, clinicUserDirectory, searchTerm, statusFilter]);

  const statusOptions = useMemo(() => {
    if (activeTab === "agenda") {
      return [
        { value: "all", label: "Todos" },
        { value: "scheduled", label: "Agendado" },
        { value: "in_progress", label: "Em andamento" },
        { value: "completed", label: "Concluído" },
        { value: "cancelled", label: "Cancelado" }
      ];
    }
    if (activeTab === "comercial") {
      return [
        { value: "all", label: "Todos" },
        { value: "draft", label: "Rascunho" },
        { value: "sent", label: "Enviado" },
        { value: "approved", label: "Aceito" },
        { value: "converted", label: "Convertido" },
        { value: "rejected", label: "Rejeitado" }
      ];
    }
    if (activeTab === "auditoria") {
      const eventOptions = Array.from(new Set(auditEvents.map((event) => event.event_type)))
        .filter((value) => value.length > 0)
        .sort((a, b) => a.localeCompare(b))
        .slice(0, 30)
        .map((eventType) => ({
          value: eventType,
          label: auditEventLabel(eventType)
        }));

      return [{ value: "all", label: "Todos" }, ...eventOptions];
    }
    return [
      { value: "all", label: "Todos" },
      { value: "in", label: "Entrada" },
      { value: "out", label: "Saída" },
      { value: "adjustment_plus", label: "Ajuste +" },
      { value: "adjustment_minus", label: "Ajuste -" }
    ];
  }, [activeTab, auditEvents]);

  const kpiCards = useMemo(() => {
    if (activeTab === "agenda") {
      const total = filteredAppointments.length;
      const completed = filteredAppointments.filter((row) => row.status === "completed").length;
      const inProgress = filteredAppointments.filter((row) => row.status === "in_progress").length;
      const cancelled = filteredAppointments.filter((row) => row.status === "cancelled").length;
      const cancelRate = total > 0 ? (cancelled / total) * 100 : 0;
      return [
        { label: "Atendimentos", value: String(total) },
        { label: "Concluídos", value: String(completed) },
        { label: "Em andamento", value: String(inProgress) },
        { label: "Taxa de cancelamento", value: `${cancelRate.toFixed(1)}%` }
      ];
    }
    if (activeTab === "comercial") {
      const total = filteredQuotes.length;
      const converted = filteredQuotes.filter((row) => row.status === "converted").length;
      const approved = filteredQuotes.filter((row) => row.status === "approved").length;
      const realized = filteredQuotes
        .filter((row) => row.status === "approved" || row.status === "converted")
        .reduce((sum, row) => sum + toNumber(row.total), 0);
      return [
        { label: "Orçamentos", value: String(total) },
        { label: "Convertidos", value: String(converted) },
        { label: "Aceitos", value: String(approved) },
        { label: "Receita potencial", value: formatCurrency(realized) }
      ];
    }

    if (activeTab === "auditoria") {
      const total = filteredAuditEvents.length;
      const actors = new Set(
        filteredAuditEvents
          .map((event) => event.actor_user_id)
          .filter((value): value is string => Boolean(value))
      ).size;
      const criticalEvents = filteredAuditEvents.filter(
        (event) =>
          event.event_type.includes("deleted") ||
          event.event_type.includes("revoked") ||
          event.event_type.includes("status_changed")
      ).length;
      const latestEvent = filteredAuditEvents[0]?.created_at ?? null;

      return [
        { label: "Eventos", value: String(total) },
        { label: "Atores únicos", value: String(actors) },
        { label: "Eventos críticos", value: String(criticalEvents) },
        { label: "Último evento", value: formatDateTime(latestEvent) }
      ];
    }

    const total = filteredMovements.length;
    const inputs = filteredMovements.filter(
      (row) => row.movement_type === "in" || row.movement_type === "adjustment_plus"
    ).length;
    const outputs = filteredMovements.filter(
      (row) => row.movement_type === "out" || row.movement_type === "adjustment_minus"
    ).length;
    const movedValue = filteredMovements.reduce((sum, row) => {
      return sum + toNumber(row.quantity) * toNumber(row.unit_cost);
    }, 0);
    return [
      { label: "Movimentos", value: String(total) },
      { label: "Entradas", value: String(inputs) },
      { label: "Saídas", value: String(outputs) },
      { label: "Valor movimentado", value: formatCurrency(movedValue) }
    ];
  }, [activeTab, filteredAppointments, filteredAuditEvents, filteredMovements, filteredQuotes]);

  function handleExportCsv() {
    if (activeTab === "agenda") {
      const rows: string[][] = [["ID", "Tutor", "Pet", "Tipo", "Status", "Início", "Fim"]];
      for (const row of filteredAppointments) {
        rows.push([
          row.id,
          firstRelationItem(row.customers)?.full_name ?? "Não informado",
          firstRelationItem(row.pets)?.name ?? "Não informado",
          appointmentTypeLabel(row.appointment_type),
          appointmentStatusLabel(row.status),
          formatDateTime(row.scheduled_start),
          formatDateTime(row.scheduled_end)
        ]);
      }
      downloadCsv("relatorio-agenda.csv", rows);
      setSuccessMessage("Relatório de agenda exportado.");
      return;
    }

    if (activeTab === "comercial") {
      const rows: string[][] = [["Orçamento", "Tutor", "Pet", "Status", "Criado em", "Total"]];
      for (const row of filteredQuotes) {
        rows.push([
          row.quote_number ? `#${row.quote_number}` : row.id.slice(0, 8),
          firstRelationItem(row.customers)?.full_name ?? "Não informado",
          firstRelationItem(row.pets)?.name ?? "Não informado",
          quoteStatusLabel(row.status),
          formatDateTime(row.created_at),
          toNumber(row.total).toFixed(2)
        ]);
      }
      downloadCsv("relatorio-comercial.csv", rows);
      setSuccessMessage("Relatório comercial exportado.");
      return;
    }

    if (activeTab === "auditoria") {
      const rows: string[][] = [
        ["ID", "Data", "Evento", "Entidade", "Registro", "Ator", "Resumo payload"]
      ];

      for (const row of filteredAuditEvents) {
        rows.push([
          row.id,
          formatDateTime(row.created_at),
          row.event_type,
          row.entity_type,
          row.entity_id ?? "-",
          formatClinicUserName(row.actor_user_id, clinicUserDirectory, { systemLabel: "-" }),
          payloadSummary(row.payload)
        ]);
      }

      downloadCsv("relatorio-auditoria.csv", rows);
      setSuccessMessage("Relatório de auditoria exportado.");
      return;
    }

    const rows: string[][] = [
      ["ID", "Item", "Tipo", "Movimento", "Quantidade", "Custo unitário", "Motivo", "Data"]
    ];
    for (const row of filteredMovements) {
      const item = firstRelationItem(row.catalog_items);
      rows.push([
        row.id,
        item?.name ?? "Não informado",
        item?.kind === "service" ? "Serviço" : "Produto",
        movementTypeLabel(row.movement_type),
        toNumber(row.quantity).toFixed(3),
        toNumber(row.unit_cost).toFixed(2),
        row.reason ?? "-",
        formatDateTime(row.created_at)
      ]);
    }
    downloadCsv("relatorio-estoque.csv", rows);
    setSuccessMessage("Relatório de estoque exportado.");
  }

  const hasDataset =
    (activeTab === "agenda" && canReadAgenda) ||
    (activeTab === "comercial" && canReadQuotes) ||
    (activeTab === "estoque" && canReadStock) ||
    (activeTab === "auditoria" && canReadAudit);

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Financeiro", "Relatórios"]}
        title="Central de relatórios"
        description={`Análise operacional e comercial da ${clinicName} com filtros por período e exportação.`}
        actions={
          <div className={styles.actionsInline}>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadData(true)}
              disabled={loading || refreshing}
            >
              <RefreshCw size={15} className={refreshing ? styles.spin : undefined} /> Atualizar
            </Button>
            <Button type="button" onClick={handleExportCsv} disabled={!hasDataset}>
              <Download size={15} /> Exportar CSV
            </Button>
          </div>
        }
      />

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      {successMessage ? <p className={styles.success}>{successMessage}</p> : null}

      <Card>
        <CardHeader
          title="Filtros de análise"
          description="Defina período, domínio e status para gerar o recorte desejado."
        />
        <CardBody>
          <div className={styles.filtersGrid}>
            <Input
              id="relatorios-start"
              type="date"
              label="Data inicial"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
            <Input
              id="relatorios-end"
              type="date"
              label="Data final"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
            <Input
              id="relatorios-search"
              label="Busca"
              helpText="Busca textual no dataset da aba ativa."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Cliente, pet, item ou status"
            />
            <Select
              id="relatorios-status"
              label="Status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={statusOptions}
            />
          </div>

          <Tabs
            value={activeTab}
            onChange={(value) => setActiveTab(value as ReportTab)}
            options={reportTabOptions}
          />
        </CardBody>
      </Card>

      {hasDataset ? (
        <>
          <section className={styles.kpiGrid}>
            {kpiCards.map((card) => (
              <article key={card.label} className={styles.kpiCard}>
                <p className={styles.kpiLabel}>{card.label}</p>
                <p className={styles.kpiValue}>{card.value}</p>
              </article>
            ))}
          </section>

          <CollapsibleCardSection
            title="Resultado detalhado"
            description="Tabela consolidada da aba ativa com os filtros aplicados."
            storageKey="relatorios.resultado-detalhado"
          >
              {activeTab === "agenda" ? (
                <DataTable
                  data={filteredAppointments}
                  totalLabel={`${filteredAppointments.length} atendimento(s) no período`}
                  emptyMessage={
                    loading
                      ? "Carregando relatório de agenda..."
                      : "Sem atendimentos para os filtros escolhidos."
                  }
                  columns={[
                    {
                      key: "id",
                      header: "Paciente",
                      render: (row) => (
                        <div className={styles.entityCell}>
                          <strong>{firstRelationItem(row.pets)?.name ?? "Pet não informado"}</strong>
                          <span>{firstRelationItem(row.customers)?.full_name ?? "Tutor não informado"}</span>
                        </div>
                      )
                    },
                    {
                      key: "appointment_type",
                      header: "Tipo",
                      render: (row) => appointmentTypeLabel(row.appointment_type)
                    },
                    {
                      key: "status",
                      header: "Status",
                      render: (row) => (
                        <Badge variant={appointmentStatusVariant(row.status)}>
                          {appointmentStatusLabel(row.status)}
                        </Badge>
                      )
                    },
                    {
                      key: "scheduled_start",
                      header: "Início",
                      render: (row) => formatDateTime(row.scheduled_start)
                    },
                    {
                      key: "scheduled_end",
                      header: "Fim",
                      render: (row) => formatDateTime(row.scheduled_end)
                    }
                  ]}
                />
              ) : null}

              {activeTab === "comercial" ? (
                <DataTable
                  data={filteredQuotes}
                  totalLabel={`${filteredQuotes.length} orçamento(s) no período`}
                  emptyMessage={
                    loading
                      ? "Carregando relatório comercial..."
                      : "Sem orçamentos para os filtros escolhidos."
                  }
                  columns={[
                    {
                      key: "quote_number",
                      header: "Orçamento",
                      render: (row) => (
                        <div className={styles.entityCell}>
                          <strong>{row.quote_number ? `#${row.quote_number}` : row.id.slice(0, 8)}</strong>
                          <span>{formatDateTime(row.created_at)}</span>
                        </div>
                      )
                    },
                    {
                      key: "id",
                      header: "Cliente",
                      render: (row) => (
                        <div className={styles.entityCell}>
                          <strong>
                            {firstRelationItem(row.customers)?.full_name ?? "Tutor não informado"}
                          </strong>
                          <span>{firstRelationItem(row.pets)?.name ?? "Sem pet"}</span>
                        </div>
                      )
                    },
                    {
                      key: "status",
                      header: "Status",
                      render: (row) => (
                        <Badge variant={quoteStatusVariant(row.status)}>{quoteStatusLabel(row.status)}</Badge>
                      )
                    },
                    {
                      key: "total",
                      header: "Total",
                      render: (row) => formatCurrency(toNumber(row.total))
                    },
                    {
                      key: "converted_at",
                      header: "Conversão",
                      render: (row) => formatDateTime(row.converted_at)
                    }
                  ]}
                />
              ) : null}

              {activeTab === "estoque" ? (
                <DataTable
                  data={filteredMovements}
                  totalLabel={`${filteredMovements.length} movimentação(ões) no período`}
                  emptyMessage={
                    loading
                      ? "Carregando relatório de estoque..."
                      : "Sem movimentações para os filtros escolhidos."
                  }
                  columns={[
                    {
                      key: "id",
                      header: "Item",
                      render: (row) => {
                        const item = firstRelationItem(row.catalog_items);
                        return (
                          <div className={styles.entityCell}>
                            <strong>{item?.name ?? "Item não identificado"}</strong>
                            <span>{item?.kind === "service" ? "Serviço" : "Produto"}</span>
                          </div>
                        );
                      }
                    },
                    {
                      key: "movement_type",
                      header: "Movimento",
                      render: (row) => (
                        <Badge variant={movementTypeVariant(row.movement_type)}>
                          {movementTypeLabel(row.movement_type)}
                        </Badge>
                      )
                    },
                    {
                      key: "quantity",
                      header: "Quantidade",
                      render: (row) => toNumber(row.quantity).toFixed(3)
                    },
                    {
                      key: "unit_cost",
                      header: "Custo unitário",
                      render: (row) => formatCurrency(toNumber(row.unit_cost))
                    },
                    {
                      key: "created_at",
                      header: "Data",
                      render: (row) => formatDateTime(row.created_at)
                    }
                  ]}
                />
              ) : null}

              {activeTab === "auditoria" ? (
                <DataTable
                  data={filteredAuditEvents}
                  totalLabel={`${filteredAuditEvents.length} evento(s) no período`}
                  emptyMessage={
                    loading
                      ? "Carregando trilha de auditoria..."
                      : "Sem eventos para os filtros escolhidos."
                  }
                  columns={[
                    {
                      key: "created_at",
                      header: "Data",
                      render: (row) => formatDateTime(row.created_at)
                    },
                    {
                      key: "event_type",
                      header: "Evento",
                      render: (row) => (
                        <div className={styles.entityCell}>
                          <strong>{auditEventLabel(row.event_type)}</strong>
                          <span>{row.event_type}</span>
                        </div>
                      )
                    },
                    {
                      key: "entity_type",
                      header: "Entidade",
                      render: (row) => (
                        <div className={styles.entityCell}>
                          <strong>{row.entity_type}</strong>
                          <span>{row.entity_id ?? "-"}</span>
                        </div>
                      )
                    },
                    {
                      key: "actor_user_id",
                      header: "Ator",
                      render: (row) => (
                        <div className={styles.entityCell}>
                          <strong>
                            {formatClinicUserName(row.actor_user_id, clinicUserDirectory, {
                              systemLabel: "-"
                            })}
                          </strong>
                        </div>
                      )
                    },
                    {
                      key: "payload",
                      header: "Payload",
                      render: (row) => payloadSummary(row.payload)
                    }
                  ]}
                />
              ) : null}
          </CollapsibleCardSection>
        </>
      ) : (
        <EmptyState
          title="Sem permissão para esta aba"
          description="Seu perfil não possui permissão para consultar o domínio selecionado."
        />
      )}
    </div>
  );
}
