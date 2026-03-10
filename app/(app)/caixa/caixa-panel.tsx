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
  Select
} from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./caixa.module.css";

type QuoteStatus = "draft" | "sent" | "approved" | "rejected" | "converted";
type PeriodFilter = "today" | "week" | "month";
type SupabaseRelation<T> = T | T[] | null;

interface QuoteRow {
  id: string;
  quote_number: number | null;
  status: QuoteStatus;
  total: number | string | null;
  discount_total: number | string | null;
  loyalty_discount: number | string | null;
  created_at: string;
  converted_at: string | null;
  customers: SupabaseRelation<{ full_name: string }>;
  pets: SupabaseRelation<{ name: string }>;
}

interface DailySummary {
  day: string;
  realized: number;
  open: number;
  count: number;
}

interface CaixaPanelProps {
  clinicId: string;
  clinicName: string;
  canReadQuotes: boolean;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function toNumber(value: number | string | null | undefined) {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  }).format(value);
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

function statusLabel(status: QuoteStatus) {
  if (status === "draft") return "Rascunho";
  if (status === "sent") return "Enviado";
  if (status === "approved") return "Aceito";
  if (status === "rejected") return "Rejeitado";
  return "Convertido";
}

function statusVariant(status: QuoteStatus) {
  if (status === "draft") return "gray";
  if (status === "sent") return "blue";
  if (status === "approved") return "green";
  if (status === "rejected") return "red";
  return "green";
}

function periodStart(period: PeriodFilter) {
  const now = new Date();
  if (period === "today") {
    const date = new Date(now);
    date.setHours(0, 0, 0, 0);
    return date;
  }
  if (period === "week") {
    const date = new Date(now);
    date.setDate(date.getDate() - 6);
    date.setHours(0, 0, 0, 0);
    return date;
  }
  const date = new Date(now);
  date.setDate(1);
  date.setHours(0, 0, 0, 0);
  return date;
}

function dateKey(value: string) {
  return value.slice(0, 10);
}

function buildDailySummaries(rows: QuoteRow[]) {
  const dayMap = new Map<string, DailySummary>();
  const formatter = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit"
  });

  for (const row of rows) {
    const key = dateKey(row.created_at);
    const current =
      dayMap.get(key) ??
      ({
        day: formatter.format(new Date(row.created_at)),
        realized: 0,
        open: 0,
        count: 0
      } satisfies DailySummary);

    const total = toNumber(row.total);
    if (row.status === "approved" || row.status === "converted") {
      current.realized += total;
    }
    if (row.status === "draft" || row.status === "sent") {
      current.open += total;
    }
    current.count += 1;
    dayMap.set(key, current);
  }

  return Array.from(dayMap.entries())
    .sort(([left], [right]) => (left < right ? 1 : -1))
    .slice(0, 7)
    .map((entry) => entry[1]);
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

export function CaixaPanel({ clinicId, clinicName, canReadQuotes }: CaixaPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [quotes, setQuotes] = useState<QuoteRow[]>([]);
  const [period, setPeriod] = useState<PeriodFilter>("week");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadData = useCallback(
    async (showRefreshState: boolean) => {
      if (!canReadQuotes) {
        setQuotes([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (!supabase) {
        setErrorMessage(
          "Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY."
        );
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (showRefreshState) setRefreshing(true);
      else setLoading(true);
      setErrorMessage(null);

      const start = periodStart(period);
      const quotesResult = await supabase
        .from("quotes")
        .select(
          "id, quote_number, status, total, discount_total, loyalty_discount, created_at, converted_at, customers(full_name), pets!quotes_pet_clinic_fk(name)"
        )
        .eq("clinic_id", clinicId)
        .gte("created_at", start.toISOString())
        .order("created_at", { ascending: false })
        .limit(1600);

      if (quotesResult.error) {
        setErrorMessage("Não foi possível carregar os dados financeiros do caixa.");
      }

      setQuotes((quotesResult.data ?? []) as QuoteRow[]);
      setLoading(false);
      setRefreshing(false);
    },
    [canReadQuotes, clinicId, period, supabase]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const filteredQuotes = useMemo(() => {
    const normalizedTerm = searchTerm.trim().toLowerCase();
    return quotes.filter((quote) => {
      if (statusFilter !== "all" && quote.status !== statusFilter) return false;
      if (!normalizedTerm) return true;

      const customer = firstRelationItem(quote.customers)?.full_name ?? "";
      const pet = firstRelationItem(quote.pets)?.name ?? "";
      const number = quote.quote_number ? `#${quote.quote_number}` : quote.id.slice(0, 8);
      const haystack = [customer, pet, number, statusLabel(quote.status)].join(" ").toLowerCase();
      return haystack.includes(normalizedTerm);
    });
  }, [quotes, searchTerm, statusFilter]);

  const kpis = useMemo(() => {
    const realized = filteredQuotes.filter(
      (item) => item.status === "approved" || item.status === "converted"
    );
    const open = filteredQuotes.filter((item) => item.status === "draft" || item.status === "sent");
    const sentOrApproved = filteredQuotes.filter(
      (item) => item.status === "sent" || item.status === "approved" || item.status === "converted"
    );
    const converted = filteredQuotes.filter((item) => item.status === "converted");

    const realizedTotal = realized.reduce((sum, item) => sum + toNumber(item.total), 0);
    const openTotal = open.reduce((sum, item) => sum + toNumber(item.total), 0);
    const avgTicket = realized.length > 0 ? realizedTotal / realized.length : 0;
    const conversionRate =
      sentOrApproved.length > 0 ? (converted.length / sentOrApproved.length) * 100 : 0;

    return {
      realizedTotal,
      openTotal,
      avgTicket,
      conversionRate
    };
  }, [filteredQuotes]);

  const dailySummaries = useMemo(() => buildDailySummaries(filteredQuotes), [filteredQuotes]);

  function handleExport() {
    const rows: string[][] = [
      [
        "Orçamento",
        "Tutor",
        "Pet",
        "Status",
        "Criado em",
        "Convertido em",
        "Total",
        "Desconto",
        "Desconto fidelidade"
      ]
    ];

    for (const row of filteredQuotes) {
      rows.push([
        row.quote_number ? `#${row.quote_number}` : row.id.slice(0, 8),
        firstRelationItem(row.customers)?.full_name ?? "Não informado",
        firstRelationItem(row.pets)?.name ?? "Não informado",
        statusLabel(row.status),
        formatDateTime(row.created_at),
        formatDateTime(row.converted_at),
        toNumber(row.total).toFixed(2),
        toNumber(row.discount_total).toFixed(2),
        toNumber(row.loyalty_discount).toFixed(2)
      ]);
    }

    downloadCsv(`caixa-${period}.csv`, rows);
    setSuccessMessage("Relatorio financeiro exportado em CSV.");
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Financeiro", "Caixa"]}
        title="Caixa e fechamento"
        description={`Fluxo financeiro operacional da ${clinicName} com base em orçamentos aprovados e convertidos.`}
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
            <Button type="button" onClick={handleExport} disabled={filteredQuotes.length === 0}>
              <Download size={15} /> Exportar CSV
            </Button>
          </div>
        }
      />

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      {successMessage ? <p className={styles.success}>{successMessage}</p> : null}

      {!canReadQuotes ? (
        <EmptyState
          title="Sem acesso aos dados comerciais"
          description="Para usar o caixa, o perfil precisa de leitura em orçamentos (quotes.read/write/convert)."
        />
      ) : (
        <>
          <section className={styles.kpiGrid}>
            <article className={styles.kpiCard}>
              <p className={styles.kpiLabel}>Realizado no período</p>
              <p className={styles.kpiValue}>{formatCurrency(kpis.realizedTotal)}</p>
            </article>
            <article className={styles.kpiCard}>
              <p className={styles.kpiLabel}>Em aberto</p>
              <p className={styles.kpiValue}>{formatCurrency(kpis.openTotal)}</p>
            </article>
            <article className={styles.kpiCard}>
              <p className={styles.kpiLabel}>Ticket medio</p>
              <p className={styles.kpiValue}>{formatCurrency(kpis.avgTicket)}</p>
            </article>
            <article className={styles.kpiCard}>
              <p className={styles.kpiLabel}>Taxa de conversão</p>
              <p className={styles.kpiValue}>{kpis.conversionRate.toFixed(1)}%</p>
            </article>
          </section>

          <Card>
            <CardHeader
              title="Filtros financeiros"
              description="Refine o fechamento por período, status e busca textual."
            />
            <CardBody>
              <div className={styles.filtersGrid}>
                <Input
                  id="caixa-search"
                  label="Buscar orçamento"
                  helpText="Pesquise por número, tutor, pet ou status."
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="#orçamento, tutor ou pet"
                />
                <Select
                  id="caixa-period"
                  label="Período"
                  helpText="Define a janela de cálculo do fechamento."
                  value={period}
                  onChange={(event) => setPeriod(event.target.value as PeriodFilter)}
                  options={[
                    { value: "today", label: "Hoje" },
                    { value: "week", label: "Últimos 7 dias" },
                    { value: "month", label: "Mês atual" }
                  ]}
                />
                <Select
                  id="caixa-status"
                  label="Status"
                  helpText="Filtra o fluxo por etapa do orçamento."
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  options={[
                    { value: "all", label: "Todos" },
                    { value: "draft", label: "Rascunho" },
                    { value: "sent", label: "Enviado" },
                    { value: "approved", label: "Aceito" },
                    { value: "converted", label: "Convertido" },
                    { value: "rejected", label: "Rejeitado" }
                  ]}
                />
              </div>
            </CardBody>
          </Card>

          <section className={styles.contentGrid}>
            <Card>
              <CardHeader
                title="Fechamento diário"
                description="Resumo dos últimos dias com realizado, aberto e volume de orçamentos."
              />
              <CardBody>
                <div className={styles.dailyGrid}>
                  {dailySummaries.length === 0 ? (
                    <p className={styles.muted}>Nenhum movimento no período selecionado.</p>
                  ) : (
                    dailySummaries.map((day) => (
                      <article key={day.day} className={styles.dailyCard}>
                        <p className={styles.dailyLabel}>{day.day}</p>
                        <p className={styles.dailyValue}>{formatCurrency(day.realized)}</p>
                        <p className={styles.dailySub}>Aberto: {formatCurrency(day.open)}</p>
                        <p className={styles.dailySub}>{day.count} orçamento(s)</p>
                      </article>
                    ))
                  )}
                </div>
              </CardBody>
            </Card>
          </section>

          <CollapsibleCardSection
            title="Movimentações por orçamento"
            description="Base de suporte para auditoria do caixa e conferência do fechamento."
            storageKey="caixa.movimentacoes"
          >
              <DataTable
                data={filteredQuotes}
                totalLabel={`${filteredQuotes.length} registro(s) financeiro(s)`}
                emptyMessage={
                  loading ? "Carregando movimentações..." : "Nenhum movimento encontrado."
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
                    key: "customers",
                    header: "Cliente",
                    render: (row) => (
                      <div className={styles.entityCell}>
                        <strong>{firstRelationItem(row.customers)?.full_name ?? "Não informado"}</strong>
                        <span>{firstRelationItem(row.pets)?.name ?? "Sem pet"}</span>
                      </div>
                    )
                  },
                  {
                    key: "status",
                    header: "Status",
                    render: (row) => (
                      <Badge variant={statusVariant(row.status)}>{statusLabel(row.status)}</Badge>
                    )
                  },
                  {
                    key: "total",
                    header: "Total",
                    render: (row) => formatCurrency(toNumber(row.total))
                  },
                  {
                    key: "discount_total",
                    header: "Descontos",
                    render: (row) =>
                      formatCurrency(toNumber(row.discount_total) + toNumber(row.loyalty_discount))
                  },
                  {
                    key: "converted_at",
                    header: "Conversão",
                    render: (row) => formatDateTime(row.converted_at)
                  }
                ]}
              />
          </CollapsibleCardSection>
        </>
      )}
    </div>
  );
}
