"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarRange, Download, Plus } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, Button, Card, CardBody, CardHeader, Dropdown, Input, Tabs } from "@/components/ui";
import { buildCsvContent } from "@/lib/schedule-export";
import styles from "./dashboard.module.css";

type PeriodFilter = "today" | "week" | "month" | "custom";
type SyncState = "sincronizado" | "erro";
type Tone = "blue" | "green" | "orange" | "red";
type AnalyticsTab = "operacao" | "comercial";

interface KpiTile {
  id: string;
  label: string;
  value: string;
  delta: string;
  tone: Tone;
}

interface ChartPoint {
  day: string;
  atendimentos: number;
  faturamento: number;
  key: string;
}

interface DistributionPoint {
  label: string;
  value: number;
}

interface ActiveRange {
  startIso: string;
  endIso: string;
  label: string;
  stamp: string;
  exportSlug: string;
  startInput: string;
  endInput: string;
}

interface UpcomingAppointment {
  id: string;
  petName: string;
  tutorName: string;
  time: string;
  type: string;
  professional: string;
  href: string;
}

interface RecentRegistration {
  id: string;
  name: string;
  pet: string;
  createdAt: string;
  href: string;
}

interface DashboardData {
  syncState: SyncState;
  syncMessage: string;
  activeRange: ActiveRange;
  kpis: KpiTile[];
  chartData: ChartPoint[];
  appointmentTypeData: DistributionPoint[];
  quoteStatusData: DistributionPoint[];
  quoteValueData: DistributionPoint[];
  upcomingAppointments: UpcomingAppointment[];
  recentRegistrations: RecentRegistration[];
  pendingToday: number;
  overdueVaccinations: number;
  approvedQuotes: number;
}

interface DashboardPanelProps {
  initialData: DashboardData;
  initialPeriod: PeriodFilter;
}

const OperationalChart = dynamic(
  () => import("./operational-chart").then((module) => module.OperationalChart),
  {
    ssr: false,
    loading: () => <div className={styles.chartLoading}>Carregando gráfico...</div>
  }
);

const MetricBarChart = dynamic(
  () => import("./operational-chart").then((module) => module.MetricBarChart),
  {
    ssr: false,
    loading: () => <div className={styles.chartLoading}>Carregando gráfico...</div>
  }
);

function toneClass(tone: Tone) {
  if (tone === "blue") return styles.toneBlue;
  if (tone === "green") return styles.toneGreen;
  if (tone === "orange") return styles.toneOrange;
  return styles.toneRed;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  }).format(value);
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(date);
}

function formatCompactNumber(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    notation: "compact",
    compactDisplay: "short",
    maximumFractionDigits: value >= 1000 ? 1 : 0
  }).format(value);
}

function formatCompactCurrency(value: number) {
  if (Math.abs(value) < 1000) {
    return formatCurrency(value);
  }

  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    notation: "compact",
    compactDisplay: "short",
    maximumFractionDigits: 1
  }).format(value);
}

export function DashboardPanel({ initialData, initialPeriod }: DashboardPanelProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [analyticsTab, setAnalyticsTab] = useState<AnalyticsTab>("operacao");
  const [period, setPeriod] = useState<PeriodFilter>(initialPeriod);
  const [customStartInput, setCustomStartInput] = useState(initialData.activeRange.startInput);
  const [customEndInput, setCustomEndInput] = useState(initialData.activeRange.endInput);

  useEffect(() => {
    setPeriod(initialPeriod);
    setCustomStartInput(initialData.activeRange.startInput);
    setCustomEndInput(initialData.activeRange.endInput);
  }, [initialData.activeRange.endInput, initialData.activeRange.startInput, initialPeriod]);

  const customRangeError = useMemo(() => {
    const start = customStartInput ? new Date(`${customStartInput}T00:00:00`) : null;
    const end = customEndInput ? new Date(`${customEndInput}T00:00:00`) : null;

    if (!start || Number.isNaN(start.getTime()) || !end || Number.isNaN(end.getTime())) {
      return "Selecione a data inicial e a data final.";
    }

    if (start > end) {
      return "A data inicial não pode ser maior que a data final.";
    }

    return null;
  }, [customEndInput, customStartInput]);

  const hasPendingCustomRange =
    customStartInput !== initialData.activeRange.startInput ||
    customEndInput !== initialData.activeRange.endInput ||
    initialPeriod !== "custom";

  function replaceQuery(nextPeriod: PeriodFilter, customRange?: { start: string; end: string }) {
    const params = new URLSearchParams(searchParams.toString());

    if (nextPeriod === "today") {
      params.delete("period");
      params.delete("start");
      params.delete("end");
    } else {
      params.set("period", nextPeriod);
      if (nextPeriod === "custom" && customRange) {
        params.set("start", customRange.start);
        params.set("end", customRange.end);
      } else {
        params.delete("start");
        params.delete("end");
      }
    }

    startTransition(() => {
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  function handlePeriodChange(value: string) {
    const nextPeriod = value as PeriodFilter;
    setPeriod(nextPeriod);

    if (nextPeriod === "custom") {
      return;
    }

    replaceQuery(nextPeriod);
  }

  function applyCustomRange() {
    if (customRangeError) return;
    setPeriod("custom");
    replaceQuery("custom", { start: customStartInput, end: customEndInput });
  }

  function downloadCsvFile(filename: string, headers: string[], rows: string[][]) {
    const csv = buildCsvContent(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  }

  function handleExportDashboard() {
    if (initialData.syncState !== "sincronizado") return;
    const generatedAt = new Date();
    const rows: string[][] = [
      ["Resumo", "Período", initialData.activeRange.label, initialData.activeRange.stamp, "", ""],
      ["Resumo", "Status da sincronização", initialData.syncMessage, "", "", ""],
      ["Resumo", "Exportado em", formatDateTime(generatedAt.toISOString()), "", "", ""],
      ["Indicadores", "Agendamentos aguardando check-in", String(initialData.pendingToday), "", "", ""],
      ["Indicadores", "Vacinas atrasadas", String(initialData.overdueVaccinations), "", "", ""],
      ["Indicadores", "Orçamentos aprovados", String(initialData.approvedQuotes), "", "", ""]
    ];

    for (const kpi of initialData.kpis) rows.push(["KPIs", kpi.label, kpi.value, kpi.delta, kpi.tone, ""]);
    for (const point of initialData.chartData) rows.push(["Atendimentos e faturamento", point.day, String(point.atendimentos), formatCurrency(point.faturamento), "", ""]);
    for (const point of initialData.appointmentTypeData) rows.push(["Distribuição de atendimentos", point.label, String(point.value), "", "", ""]);
    for (const point of initialData.quoteStatusData) rows.push(["Pipeline comercial", point.label, String(point.value), "", "", ""]);
    for (const point of initialData.quoteValueData) rows.push(["Valor por etapa", point.label, formatCurrency(point.value), "", "", ""]);
    for (const appointment of initialData.upcomingAppointments) rows.push(["Próximos agendamentos", appointment.petName, appointment.tutorName, appointment.time, appointment.type, appointment.professional]);
    for (const registration of initialData.recentRegistrations) rows.push(["Últimos cadastros", registration.name, registration.pet, registration.createdAt, "", ""]);

    downloadCsvFile(`painel-operacional-${initialData.activeRange.exportSlug}.csv`, ["Seção", "Item", "Detalhe 1", "Detalhe 2", "Detalhe 3", "Detalhe 4"], rows);
  }

  function handleExportAppointments() {
    if (initialData.syncState !== "sincronizado") return;
    downloadCsvFile(
      `proximos-agendamentos-fila-atual-${initialData.activeRange.endInput}.csv`,
      ["Pet", "Tutor", "Horário", "Tipo", "Profissional", "Link"],
      initialData.upcomingAppointments.map((appointment) => [appointment.petName, appointment.tutorName, appointment.time, appointment.type, appointment.professional, appointment.href])
    );
  }

  function handleExportRegistrations() {
    if (initialData.syncState !== "sincronizado") return;
    downloadCsvFile(
      `cadastros-${initialData.activeRange.exportSlug}.csv`,
      ["Cliente", "Pet", "Criado em", "Perfil"],
      initialData.recentRegistrations.map((registration) => [registration.name, registration.pet, registration.createdAt, registration.href])
    );
  }

  return (
    <div className={styles.grid}>
      <PageHeader
        breadcrumbs={["CoVet", "Operação", "Dashboard"]}
        title="Painel Operacional"
        description="Visão consolidada de atendimento, comercial e financeiro da unidade."
        actions={
          <Button type="button" onClick={() => router.push("/agenda?novo=1")}>
            <Plus size={15} /> Novo agendamento
          </Button>
        }
      />

      {initialData.syncState !== "sincronizado" ? (
        <div className={styles.syncRow}>
          <Badge variant={initialData.syncState === "erro" ? "red" : "gray"}>{initialData.syncMessage}</Badge>
        </div>
      ) : null}

      <section className={styles.controlsSection}>
        <Card>
          <CardHeader
            title="Período e exportação"
            description="Escolha rapidamente a janela de análise e exporte os dados visíveis com clareza."
            actions={<Badge variant="gray">{initialData.activeRange.label}</Badge>}
          />
          <CardBody>
            <div className={styles.controlsGrid}>
              <div className={styles.controlBlock}>
                <p className={styles.controlLabel}>Período de visualização</p>
                <Tabs value={period} onChange={handlePeriodChange} options={[{ value: "today", label: "Hoje" }, { value: "week", label: "7 dias" }, { value: "month", label: "Este mês" }, { value: "custom", label: "Personalizado" }]} />
                {period === "custom" ? (
                  <div className={styles.customRangeGrid}>
                    <Input id="dashboard-range-start" type="date" label="Data inicial" value={customStartInput} onChange={(event) => setCustomStartInput(event.target.value)} />
                    <Input id="dashboard-range-end" type="date" label="Data final" value={customEndInput} onChange={(event) => setCustomEndInput(event.target.value)} />
                    <div className={styles.customRangeActions}>
                      <Button type="button" variant="secondary" onClick={applyCustomRange} disabled={Boolean(customRangeError) || !hasPendingCustomRange || isPending}>
                        <CalendarRange size={15} /> Aplicar período
                      </Button>
                      {customRangeError ? <p className={styles.controlHintError}>{customRangeError}</p> : hasPendingCustomRange ? <p className={styles.controlHint}>Há alterações de período ainda não aplicadas.</p> : <p className={styles.controlHint}>Período personalizado aplicado ao painel.</p>}
                    </div>
                  </div>
                ) : (
                  <p className={styles.controlHint}>O período selecionado atualiza KPIs, gráficos e os últimos cadastros da tela.</p>
                )}
                <div className={styles.periodSummary}>
                  <span className={styles.periodSummaryLabel}>Período selecionado</span>
                  <strong>{initialData.activeRange.stamp}</strong>
                </div>
              </div>

              <div className={styles.controlBlock}>
                <p className={styles.controlLabel}>Exportação</p>
                <div className={styles.exportActions}>
                  {initialData.syncState === "sincronizado" ? (
                    <Dropdown
                      trigger={<span className={styles.exportTrigger}><Download size={15} /> Exportar dados</span>}
                      items={[
                        { id: "dashboard-overview", label: "Painel consolidado (.csv)", onSelect: handleExportDashboard },
                        { id: "dashboard-appointments", label: "Próximos agendamentos (.csv)", onSelect: handleExportAppointments },
                        { id: "dashboard-registrations", label: "Últimos cadastros (.csv)", onSelect: handleExportRegistrations }
                      ]}
                    />
                  ) : (
                    <Button type="button" variant="secondary" disabled><Download size={15} /> Exportar dados</Button>
                  )}
                </div>
                <p className={styles.controlHint}>O painel consolidado e os cadastros respeitam o período selecionado. A fila de próximos agendamentos exporta o estado atual.</p>
              </div>
            </div>
          </CardBody>
        </Card>
      </section>

      <section className={styles.kpiGrid}>
        {initialData.kpis.map((kpi) => (
          <article key={kpi.id} className={`${styles.kpiTile} ${toneClass(kpi.tone)}`}>
            <p className={styles.kpiLabel}>{kpi.label}</p>
            <p className={styles.kpiValue}>{kpi.value}</p>
            <p className={styles.kpiDelta}>{kpi.delta}</p>
          </article>
        ))}
      </section>

      <section className={styles.analyticsSection}>
        <Card>
          <CardHeader
            title="Radar operacional"
            description="Gráficos centralizados com leitura real da agenda e do comercial."
            actions={<Tabs value={analyticsTab} onChange={(value) => setAnalyticsTab(value as AnalyticsTab)} options={[{ value: "operacao", label: "Operação" }, { value: "comercial", label: "Comercial" }]} />}
          />
          <CardBody>
            {analyticsTab === "operacao" ? (
              <div className={styles.analyticsGrid}>
                <article className={styles.analyticsPanel}>
                  <div className={styles.analyticsHeader}>
                    <p className={styles.analyticsEyebrow}>Volume diário</p>
                    <h3 className={styles.analyticsTitle}>Atendimentos x faturamento aceito</h3>
                    <p className={styles.analyticsText}>Comparativo diário com eixos separados para manter a leitura estável.</p>
                  </div>
                  <div className={styles.analyticsChartWrap}><OperationalChart data={initialData.chartData} /></div>
                </article>
                <article className={styles.analyticsPanel}>
                  <div className={styles.analyticsHeader}>
                    <p className={styles.analyticsEyebrow}>Mix clínico</p>
                    <h3 className={styles.analyticsTitle}>Distribuição por tipo de atendimento</h3>
                    <p className={styles.analyticsText}>Mostra em quais frentes a demanda do período está concentrada.</p>
                  </div>
                  <div className={styles.analyticsChartWrap}>
                    <MetricBarChart data={initialData.appointmentTypeData} color="#2274e5" name="Atendimentos" valueFormatter={(value) => `${value} atendimento(s)`} tickFormatter={formatCompactNumber} />
                  </div>
                </article>
              </div>
            ) : (
              <div className={styles.analyticsGrid}>
                <article className={styles.analyticsPanel}>
                  <div className={styles.analyticsHeader}>
                    <p className={styles.analyticsEyebrow}>Pipeline</p>
                    <h3 className={styles.analyticsTitle}>Orçamentos por status</h3>
                    <p className={styles.analyticsText}>Ajuda a identificar concentração em rascunho, envio e conversão.</p>
                  </div>
                  <div className={styles.analyticsChartWrap}>
                    <MetricBarChart data={initialData.quoteStatusData} color="#c4811f" name="Orçamentos" valueFormatter={(value) => `${value} orçamento(s)`} tickFormatter={formatCompactNumber} />
                  </div>
                </article>
                <article className={styles.analyticsPanel}>
                  <div className={styles.analyticsHeader}>
                    <p className={styles.analyticsEyebrow}>Valor acumulado</p>
                    <h3 className={styles.analyticsTitle}>Valor financeiro por etapa</h3>
                    <p className={styles.analyticsText}>Separa o valor da carteira em aberto, aceito, convertido e rejeitado.</p>
                  </div>
                  <div className={styles.analyticsChartWrap}>
                    <MetricBarChart data={initialData.quoteValueData} color="#12a05e" name="Valor" valueFormatter={formatCurrency} tickFormatter={formatCompactCurrency} />
                  </div>
                </article>
              </div>
            )}
          </CardBody>
        </Card>
      </section>

      <section className={`${styles.contentGrid} ${styles.singleColumn}`}>
        <Card>
          <CardHeader title="Próximos agendamentos" description="Fila operacional para os próximos horários." actions={<Badge variant="blue">Agenda</Badge>} />
          <CardBody>
            <div className={styles.listStack}>
              {initialData.upcomingAppointments.length === 0 ? (
                <article className={styles.listItem}><div className={styles.lineSecondary}>Nenhum agendamento futuro encontrado.</div></article>
              ) : (
                initialData.upcomingAppointments.map((appointment) => (
                  <Link key={appointment.id} href={appointment.href} className={`${styles.listItem} ${styles.listItemLink}`} aria-label={`Abrir detalhes de ${appointment.tutorName}`}>
                    <div className={styles.linePrimary}><strong>{appointment.petName}</strong><Badge variant="gray">{appointment.time}</Badge></div>
                    <div className={styles.lineSecondary}><span>{appointment.tutorName}</span><span>|</span><span>{appointment.type}</span></div>
                    <div className={styles.lineSecondary}>{appointment.professional}</div>
                  </Link>
                ))
              )}
            </div>
          </CardBody>
        </Card>
      </section>

      <section className={styles.contentGrid}>
        <Card>
          <CardHeader title="Últimos cadastros" description="Clientes cadastrados dentro do período selecionado." />
          <CardBody>
            <div className={styles.listStack}>
              {initialData.recentRegistrations.length === 0 ? (
                <article className={styles.listItem}><div className={styles.lineSecondary}>Nenhum cadastro encontrado para o período selecionado.</div></article>
              ) : (
                initialData.recentRegistrations.map((registration) => (
                  <Link key={registration.id} href={registration.href} className={`${styles.listItem} ${styles.listItemLink}`} aria-label={`Abrir perfil de ${registration.name}`}>
                    <div className={styles.linePrimary}><strong>{registration.name}</strong><span>{registration.createdAt}</span></div>
                    <div className={styles.lineSecondary}>Pet: {registration.pet}</div>
                  </Link>
                ))
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Resumo operacional" description="Indicadores críticos para ação imediata." />
          <CardBody>
            <div className={styles.listStack}>
              <article className={styles.listItem}>
                <div className={styles.linePrimary}><strong>{initialData.pendingToday}</strong><Badge variant="orange">Aguardando check-in</Badge></div>
                <div className={styles.lineSecondary}>Agendamentos de hoje ainda não iniciados</div>
              </article>
              <article className={styles.listItem}>
                <div className={styles.linePrimary}><strong>{initialData.overdueVaccinations}</strong><Badge variant="red">Vacinas atrasadas</Badge></div>
                <div className={styles.lineSecondary}>Pacientes com vacinação pendente</div>
              </article>
              <article className={styles.listItem}>
                <div className={styles.linePrimary}><strong>{initialData.approvedQuotes}</strong><Badge variant="green">Orçamentos aceitos</Badge></div>
                <div className={styles.lineSecondary}>Conversões aceitas no período selecionado</div>
              </article>
            </div>
          </CardBody>
        </Card>
      </section>
    </div>
  );
}
