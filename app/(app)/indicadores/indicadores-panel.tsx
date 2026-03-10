"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Select
} from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./indicadores.module.css";

type PeriodFilter = "week" | "month" | "quarter";
type AppointmentType = "consultation" | "vaccine" | "exam" | "surgery" | "grooming";
type AppointmentStatus = "scheduled" | "in_progress" | "completed" | "cancelled";
type QuoteStatus = "draft" | "sent" | "approved" | "rejected" | "converted";
type VaccinationStatus = "scheduled" | "completed" | "overdue" | "cancelled";
type ExamStatus = "requested" | "collected" | "processing" | "completed" | "cancelled";

interface AppointmentIndicatorRow {
  id: string;
  appointment_type: AppointmentType;
  status: AppointmentStatus;
  scheduled_start: string;
}

interface QuoteIndicatorRow {
  id: string;
  status: QuoteStatus;
  total: number | string | null;
  created_at: string;
}

interface VaccinationIndicatorRow {
  id: string;
  vaccine_name: string;
  status: VaccinationStatus;
  next_due_date: string | null;
  application_date: string | null;
  created_at: string;
}

interface ExamIndicatorRow {
  id: string;
  status: ExamStatus;
  requested_date: string;
  result_due_date: string | null;
  result_date: string | null;
}

interface CustomerIndicatorRow {
  id: string;
  created_at: string;
}

interface BarMetric {
  label: string;
  value: number;
  share: number;
}

interface IndicadoresPanelProps {
  clinicId: string;
  clinicName: string;
  canReadAgenda: boolean;
  canReadQuotes: boolean;
  canReadVaccines: boolean;
  canReadExams: boolean;
  canReadCustomers: boolean;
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

function formatPercentage(value: number | null) {
  if (value === null) return "-";
  return `${value.toFixed(1)}%`;
}

function percentage(part: number, whole: number) {
  if (whole <= 0) return null;
  return (part / whole) * 100;
}

function toDateSafe(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function average(values: number[]) {
  if (values.length === 0) return null;
  return values.reduce((sum, item) => sum + item, 0) / values.length;
}

function buildPeriodStart(period: PeriodFilter) {
  const now = new Date();
  if (period === "week") {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  if (period === "month") {
    const start = new Date(now);
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  const start = new Date(now);
  start.setMonth(start.getMonth() - 2);
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  return start;
}

function appointmentTypeLabel(value: AppointmentType) {
  if (value === "consultation") return "Consulta";
  if (value === "vaccine") return "Vacina";
  if (value === "exam") return "Exame";
  if (value === "surgery") return "Cirurgia";
  return "Banho e tosa";
}

function quoteStatusLabel(value: QuoteStatus) {
  if (value === "draft") return "Rascunho";
  if (value === "sent") return "Enviado";
  if (value === "approved") return "Aceito";
  if (value === "rejected") return "Rejeitado";
  return "Convertido";
}

export function IndicadoresPanel({
  clinicId,
  clinicName,
  canReadAgenda,
  canReadQuotes,
  canReadVaccines,
  canReadExams,
  canReadCustomers
}: IndicadoresPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [period, setPeriod] = useState<PeriodFilter>("month");
  const [appointments, setAppointments] = useState<AppointmentIndicatorRow[]>([]);
  const [quotes, setQuotes] = useState<QuoteIndicatorRow[]>([]);
  const [vaccinations, setVaccinations] = useState<VaccinationIndicatorRow[]>([]);
  const [exams, setExams] = useState<ExamIndicatorRow[]>([]);
  const [customers, setCustomers] = useState<CustomerIndicatorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

      if (showRefreshState) setRefreshing(true);
      else setLoading(true);
      setErrorMessage(null);

      const start = buildPeriodStart(period);
      const startIso = start.toISOString();
      const startDate = startIso.slice(0, 10);

      const appointmentsPromise = canReadAgenda
        ? supabase
            .from("appointments")
            .select("id, appointment_type, status, scheduled_start")
            .eq("clinic_id", clinicId)
            .gte("scheduled_start", startIso)
            .order("scheduled_start", { ascending: false })
            .limit(3000)
        : Promise.resolve({ data: [] as AppointmentIndicatorRow[], error: null });

      const quotesPromise = canReadQuotes
        ? supabase
            .from("quotes")
            .select("id, status, total, created_at")
            .eq("clinic_id", clinicId)
            .gte("created_at", startIso)
            .order("created_at", { ascending: false })
            .limit(3000)
        : Promise.resolve({ data: [] as QuoteIndicatorRow[], error: null });

      const vaccinationsPromise = canReadVaccines
        ? supabase
            .from("vaccinations")
            .select("id, vaccine_name, status, next_due_date, application_date, created_at")
            .eq("clinic_id", clinicId)
            .gte("created_at", startIso)
            .order("created_at", { ascending: false })
            .limit(3000)
        : Promise.resolve({ data: [] as VaccinationIndicatorRow[], error: null });

      const examsPromise = canReadExams
        ? supabase
            .from("exam_orders")
            .select("id, status, requested_date, result_due_date, result_date")
            .eq("clinic_id", clinicId)
            .gte("requested_date", startDate)
            .order("requested_date", { ascending: false })
            .limit(3000)
        : Promise.resolve({ data: [] as ExamIndicatorRow[], error: null });

      const customersPromise = canReadCustomers
        ? supabase
            .from("customers")
            .select("id, created_at")
            .eq("clinic_id", clinicId)
            .gte("created_at", startIso)
            .order("created_at", { ascending: false })
            .limit(3000)
        : Promise.resolve({ data: [] as CustomerIndicatorRow[], error: null });

      const [appointmentsResult, quotesResult, vaccinationsResult, examsResult, customersResult] =
        await Promise.all([
          appointmentsPromise,
          quotesPromise,
          vaccinationsPromise,
          examsPromise,
          customersPromise
        ]);

      if (
        appointmentsResult.error ||
        quotesResult.error ||
        vaccinationsResult.error ||
        examsResult.error ||
        customersResult.error
      ) {
        setErrorMessage("Parte dos indicadores não foi carregada. Revise as permissões.");
      }

      setAppointments((appointmentsResult.data ?? []) as AppointmentIndicatorRow[]);
      setQuotes((quotesResult.data ?? []) as QuoteIndicatorRow[]);
      setVaccinations((vaccinationsResult.data ?? []) as VaccinationIndicatorRow[]);
      setExams((examsResult.data ?? []) as ExamIndicatorRow[]);
      setCustomers((customersResult.data ?? []) as CustomerIndicatorRow[]);

      setLoading(false);
      setRefreshing(false);
    },
    [canReadAgenda, canReadCustomers, canReadExams, canReadQuotes, canReadVaccines, clinicId, period, supabase]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const appointmentMetrics = useMemo(() => {
    if (!canReadAgenda) {
      return {
        total: 0,
        completionRate: null as number | null,
        cancelRate: null as number | null,
        typeBars: [] as BarMetric[],
        cancelled: 0
      };
    }

    const total = appointments.length;
    const completed = appointments.filter((row) => row.status === "completed").length;
    const cancelled = appointments.filter((row) => row.status === "cancelled").length;

    const typeCounts = new Map<AppointmentType, number>();
    for (const row of appointments) {
      typeCounts.set(row.appointment_type, (typeCounts.get(row.appointment_type) ?? 0) + 1);
    }

    const typeBars = Array.from(typeCounts.entries())
      .map(([type, count]) => ({
        label: appointmentTypeLabel(type),
        value: count,
        share: total > 0 ? (count / total) * 100 : 0
      }))
      .sort((left, right) => right.value - left.value);

    return {
      total,
      completionRate: percentage(completed, total),
      cancelRate: percentage(cancelled, total),
      typeBars,
      cancelled
    };
  }, [appointments, canReadAgenda]);

  const commercialMetrics = useMemo(() => {
    if (!canReadQuotes) {
      return {
        total: 0,
        realized: null as number | null,
        conversionRate: null as number | null,
        pipelineBars: [] as BarMetric[]
      };
    }

    const total = quotes.length;
    const realized = quotes
      .filter((row) => row.status === "approved" || row.status === "converted")
      .reduce((sum, row) => sum + toNumber(row.total), 0);
    const convertable = quotes.filter(
      (row) => row.status === "sent" || row.status === "approved" || row.status === "converted"
    );
    const converted = quotes.filter((row) => row.status === "converted");
    const conversionRate = percentage(converted.length, convertable.length);

    const statusCounts = new Map<QuoteStatus, number>();
    for (const row of quotes) {
      statusCounts.set(row.status, (statusCounts.get(row.status) ?? 0) + 1);
    }

    const pipelineBars = Array.from(statusCounts.entries())
      .map(([status, count]) => ({
        label: quoteStatusLabel(status),
        value: count,
        share: total > 0 ? (count / total) * 100 : 0
      }))
      .sort((left, right) => right.value - left.value);

    return { total, realized, conversionRate, pipelineBars };
  }, [canReadQuotes, quotes]);

  const vaccinationMetrics = useMemo(() => {
    if (!canReadVaccines) {
      return {
        adherenceRate: null as number | null,
        overdueCount: 0,
        overdueTop: [] as BarMetric[]
      };
    }

    const activeBase = vaccinations.filter(
      (row) => row.status === "scheduled" || row.status === "completed" || row.status === "overdue"
    );
    const completed = activeBase.filter((row) => row.status === "completed").length;
    const overdue = vaccinations.filter((row) => row.status === "overdue");

    const overdueByName = new Map<string, number>();
    for (const item of overdue) {
      const key = item.vaccine_name || "Não informado";
      overdueByName.set(key, (overdueByName.get(key) ?? 0) + 1);
    }

    const overdueTop = Array.from(overdueByName.entries())
      .map(([name, count]) => ({
        label: name,
        value: count,
        share: overdue.length > 0 ? (count / overdue.length) * 100 : 0
      }))
      .sort((left, right) => right.value - left.value)
      .slice(0, 5);

    return {
      adherenceRate: percentage(completed, activeBase.length),
      overdueCount: overdue.length,
      overdueTop
    };
  }, [canReadVaccines, vaccinations]);

  const examMetrics = useMemo(() => {
    if (!canReadExams) {
      return {
        slaRate: null as number | null,
        avgLeadDays: null as number | null,
        overdueResults: 0
      };
    }

    const completed = exams.filter((row) => row.status === "completed");
    const slaBase = completed.filter((row) => Boolean(row.result_due_date && row.result_date));
    const slaOnTime = slaBase.filter((row) => {
      if (!row.result_due_date || !row.result_date) return false;
      const due = toDateSafe(row.result_due_date);
      const result = toDateSafe(row.result_date);
      if (!due || !result) return false;
      return result.getTime() <= due.getTime();
    });

    const leadTimes: number[] = [];
    for (const row of completed) {
      const requested = toDateSafe(row.requested_date);
      const result = row.result_date ? toDateSafe(row.result_date) : null;
      if (!requested || !result) continue;
      const diffDays = (result.getTime() - requested.getTime()) / (1000 * 60 * 60 * 24);
      if (diffDays >= 0) leadTimes.push(diffDays);
    }

    const overdueResults = exams.filter((row) => {
      if (!row.result_due_date || row.result_date) return false;
      const due = toDateSafe(row.result_due_date);
      if (!due) return false;
      return due.getTime() < Date.now();
    }).length;

    return {
      slaRate: percentage(slaOnTime.length, slaBase.length),
      avgLeadDays: average(leadTimes),
      overdueResults
    };
  }, [canReadExams, exams]);

  const alertList = useMemo(() => {
    const alerts: Array<{ label: string; value: string; tone: "orange" | "red" | "blue" }> = [];

    if (appointmentMetrics.cancelRate !== null && appointmentMetrics.cancelRate >= 20) {
      alerts.push({
        label: "Cancelamentos altos",
        value: `${appointmentMetrics.cancelRate.toFixed(1)}% dos atendimentos no período`,
        tone: "orange"
      });
    }

    if (vaccinationMetrics.overdueCount >= 5) {
      alerts.push({
        label: "Vacinas atrasadas",
        value: `${vaccinationMetrics.overdueCount} paciente(s) em atraso`,
        tone: "red"
      });
    }

    if (examMetrics.slaRate !== null && examMetrics.slaRate < 75) {
      alerts.push({
        label: "SLA de exames abaixo da meta",
        value: `Entrega no prazo em ${examMetrics.slaRate.toFixed(1)}%`,
        tone: "orange"
      });
    }

    if (alerts.length === 0) {
      alerts.push({
        label: "Operação controlada",
        value: "Sem alertas críticos para o período analisado",
        tone: "blue"
      });
    }

    return alerts;
  }, [appointmentMetrics.cancelRate, examMetrics.slaRate, vaccinationMetrics.overdueCount]);

  const canViewAnything =
    canReadAgenda || canReadQuotes || canReadVaccines || canReadExams || canReadCustomers;

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Gestão", "Indicadores"]}
        title="Indicadores executivos"
        description={`Visão sintética da performance operacional e comercial da ${clinicName}.`}
        actions={
          <div className={styles.actionsInline}>
            <Select
              id="indicadores-periodo"
              value={period}
              onChange={(event) => setPeriod(event.target.value as PeriodFilter)}
              options={[
                { value: "week", label: "Últimos 7 dias" },
                { value: "month", label: "Mês atual" },
                { value: "quarter", label: "Trimestre" }
              ]}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadData(true)}
              disabled={loading || refreshing}
            >
              <RefreshCw size={15} className={refreshing ? styles.spin : undefined} /> Atualizar
            </Button>
          </div>
        }
      />

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}

      {!canViewAnything ? (
        <EmptyState
          title="Sem permissão para indicadores"
          description="Não foi encontrada permissão de leitura para os domínios usados nesta tela."
        />
      ) : (
        <>
          <section className={styles.kpiGrid}>
            <article className={styles.kpiCard}>
              <p className={styles.kpiLabel}>Atendimentos</p>
              <p className={styles.kpiValue}>
                {canReadAgenda ? appointmentMetrics.total : "-"}
              </p>
              <p className={styles.kpiFoot}>
                Conclusão: {formatPercentage(appointmentMetrics.completionRate)}
              </p>
            </article>
            <article className={styles.kpiCard}>
              <p className={styles.kpiLabel}>Cancelamento agenda</p>
              <p className={styles.kpiValue}>
                {formatPercentage(appointmentMetrics.cancelRate)}
              </p>
              <p className={styles.kpiFoot}>{appointmentMetrics.cancelled} cancelado(s)</p>
            </article>
            <article className={styles.kpiCard}>
              <p className={styles.kpiLabel}>Receita potencial</p>
              <p className={styles.kpiValue}>
                {commercialMetrics.realized === null ? "-" : formatCurrency(commercialMetrics.realized)}
              </p>
              <p className={styles.kpiFoot}>
                Conversão: {formatPercentage(commercialMetrics.conversionRate)}
              </p>
            </article>
            <article className={styles.kpiCard}>
              <p className={styles.kpiLabel}>Adesão vacinal</p>
              <p className={styles.kpiValue}>
                {formatPercentage(vaccinationMetrics.adherenceRate)}
              </p>
              <p className={styles.kpiFoot}>{vaccinationMetrics.overdueCount} em atraso</p>
            </article>
            <article className={styles.kpiCard}>
              <p className={styles.kpiLabel}>SLA exames</p>
              <p className={styles.kpiValue}>{formatPercentage(examMetrics.slaRate)}</p>
              <p className={styles.kpiFoot}>
                Lead time médio:{" "}
                {examMetrics.avgLeadDays === null ? "-" : `${examMetrics.avgLeadDays.toFixed(1)} dia(s)`}
              </p>
            </article>
            <article className={styles.kpiCard}>
              <p className={styles.kpiLabel}>Novos clientes</p>
              <p className={styles.kpiValue}>{canReadCustomers ? customers.length : "-"}</p>
              <p className={styles.kpiFoot}>No período selecionado</p>
            </article>
          </section>

          <section className={styles.contentGrid}>
            <Card>
              <CardHeader
                title="Composição de atendimentos"
                description="Participação de cada frente no volume operacional."
              />
              <CardBody>
                {canReadAgenda && appointmentMetrics.typeBars.length > 0 ? (
                  <div className={styles.metricStack}>
                    {appointmentMetrics.typeBars.map((item) => (
                      <article key={item.label} className={styles.metricRow}>
                        <div className={styles.metricHead}>
                          <strong>{item.label}</strong>
                          <span>
                            {item.value} ({item.share.toFixed(1)}%)
                          </span>
                        </div>
                        <div className={styles.meterTrack}>
                          <span className={styles.meterFill} style={{ width: `${item.share}%` }} />
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className={styles.muted}>Sem dados de agenda para o período.</p>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Pipeline comercial"
                description="Distribuição de status para apoiar previsibilidade de receita."
              />
              <CardBody>
                {canReadQuotes && commercialMetrics.pipelineBars.length > 0 ? (
                  <div className={styles.metricStack}>
                    {commercialMetrics.pipelineBars.map((item) => (
                      <article key={item.label} className={styles.metricRow}>
                        <div className={styles.metricHead}>
                          <strong>{item.label}</strong>
                          <span>
                            {item.value} ({item.share.toFixed(1)}%)
                          </span>
                        </div>
                        <div className={styles.meterTrack}>
                          <span className={styles.meterFill} style={{ width: `${item.share}%` }} />
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className={styles.muted}>Sem dados comerciais para o período.</p>
                )}
              </CardBody>
            </Card>
          </section>

          <section className={styles.contentGrid}>
            <Card>
              <CardHeader
                title="Vacinas atrasadas por produto"
                description="Concentração de atraso para priorização ativa da equipe."
              />
              <CardBody>
                {canReadVaccines && vaccinationMetrics.overdueTop.length > 0 ? (
                  <div className={styles.metricStack}>
                    {vaccinationMetrics.overdueTop.map((item) => (
                      <article key={item.label} className={styles.metricRow}>
                        <div className={styles.metricHead}>
                          <strong>{item.label}</strong>
                          <span>{item.value}</span>
                        </div>
                        <div className={styles.meterTrack}>
                          <span className={styles.meterFill} style={{ width: `${item.share}%` }} />
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className={styles.muted}>Sem vacinas atrasadas no período selecionado.</p>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Alertas executivos"
                description="Sinais de risco para ação imediata em operação e receita."
              />
              <CardBody>
                <div className={styles.alertStack}>
                  {alertList.map((alert) => (
                    <article key={alert.label} className={styles.alertItem}>
                      <div className={styles.alertHead}>
                        <strong>{alert.label}</strong>
                        <Badge variant={alert.tone}>{alert.tone === "blue" ? "Info" : "Alerta"}</Badge>
                      </div>
                      <p>{alert.value}</p>
                    </article>
                  ))}
                </div>
                {canReadExams ? (
                  <p className={styles.muted}>
                    Exames com laudo vencido: <strong>{examMetrics.overdueResults}</strong>
                  </p>
                ) : null}
              </CardBody>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
