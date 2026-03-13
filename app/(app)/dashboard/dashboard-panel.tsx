"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarRange, Download, Plus } from "lucide-react";
import type { ReportMetaLine, ReportSection } from "@/lib/pdf-export";
import { useEffect, useMemo, useState, useTransition } from "react";
import { PageHeader } from "@/components/layout/page-header";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Dropdown,
  Input,
  MobilePageActions,
  Tabs
} from "@/components/ui";
import { useViewportMatch } from "@/lib/use-viewport-match";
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

interface DashboardExportProfile {
  clinicName: string;
  clinicLegalName: string;
  clinicTaxId: string;
  clinicEmail: string;
  clinicPhone: string;
  clinicWhatsappPhone: string;
  clinicWebsite: string;
  clinicAddress: string;
  generatedBy: string;
}

interface DashboardPanelProps {
  initialData: DashboardData;
  initialPeriod: PeriodFilter;
  exportProfile: DashboardExportProfile;
}

type ExportStatusTone = "neutral" | "error";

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

function padExportPart(value: number) {
  return String(value).padStart(2, "0");
}

function buildExportTimestamp(value: Date) {
  return [
    value.getFullYear(),
    padExportPart(value.getMonth() + 1),
    padExportPart(value.getDate())
  ].join("") + `-${padExportPart(value.getHours())}${padExportPart(value.getMinutes())}`;
}

function normalizeOptionalText(value: string) {
  const normalized = value.trim();
  return normalized.length > 0 && normalized !== "-" ? normalized : null;
}

function buildDetailLine(label: string, value: string) {
  const normalized = normalizeOptionalText(value);
  return normalized ? `${label}: ${normalized}` : null;
}

function buildClinicReportSection(profile: DashboardExportProfile): ReportSection {
  return {
    title: "Clínica emissora",
    lines: [
      profile.clinicName,
      buildDetailLine("Razão social", profile.clinicLegalName),
      buildDetailLine("Doc.", profile.clinicTaxId),
      buildDetailLine("Telefone", profile.clinicPhone),
      buildDetailLine("WhatsApp", profile.clinicWhatsappPhone),
      buildDetailLine("E-mail", profile.clinicEmail),
      buildDetailLine("Endereço", profile.clinicAddress),
      buildDetailLine("Site", profile.clinicWebsite)
    ].filter((line): line is string => Boolean(line))
  };
}

export function DashboardPanel({
  initialData,
  initialPeriod,
  exportProfile
}: DashboardPanelProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [analyticsTab, setAnalyticsTab] = useState<AnalyticsTab>("operacao");
  const [period, setPeriod] = useState<PeriodFilter>(initialPeriod);
  const [customStartInput, setCustomStartInput] = useState(initialData.activeRange.startInput);
  const [customEndInput, setCustomEndInput] = useState(initialData.activeRange.endInput);
  const [exportStatus, setExportStatus] = useState<{
    tone: ExportStatusTone;
    message: string;
  } | null>(null);
  const isMobile = useViewportMatch(760);
  const [analyticsReady, setAnalyticsReady] = useState(false);

  useEffect(() => {
    setPeriod(initialPeriod);
    setCustomStartInput(initialData.activeRange.startInput);
    setCustomEndInput(initialData.activeRange.endInput);
  }, [initialData.activeRange.endInput, initialData.activeRange.startInput, initialPeriod]);

  useEffect(() => {
    if (!isMobile) {
      setAnalyticsReady(true);
      return;
    }

    if (analyticsReady || typeof window === "undefined") {
      return;
    }

    let idleHandle: number | null = null;
    let timeoutHandle: number | null = null;

    const activateCharts = () => setAnalyticsReady(true);

    if (typeof window.requestIdleCallback === "function") {
      idleHandle = window.requestIdleCallback(activateCharts, { timeout: 250 });
    } else {
      timeoutHandle = window.setTimeout(activateCharts, 180);
    }

    return () => {
      if (idleHandle !== null && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleHandle);
      }

      if (timeoutHandle !== null) {
        window.clearTimeout(timeoutHandle);
      }
    };
  }, [analyticsReady, isMobile]);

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
  const clinicSection = useMemo(() => buildClinicReportSection(exportProfile), [exportProfile]);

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

  function buildMeta(generatedAt: Date, extras: ReportMetaLine[] = []): ReportMetaLine[] {
    return [
      { label: "Período", value: initialData.activeRange.stamp },
      { label: "Gerado em", value: formatDateTime(generatedAt.toISOString()) },
      { label: "Gerado por", value: exportProfile.generatedBy },
      ...extras
    ];
  }

  function buildOverviewRows(): string[][] {
    const rows: string[][] = [
      ["Resumo", "Período analisado", initialData.activeRange.label, initialData.activeRange.stamp],
      [
        "Resumo",
        "Status da sincronização",
        initialData.syncMessage,
        "Base operacional utilizada no momento da exportação"
      ],
      ["Indicadores", "Agendamentos aguardando check-in", String(initialData.pendingToday), "Agenda de hoje"],
      ["Indicadores", "Vacinas atrasadas", String(initialData.overdueVaccinations), "Pacientes com pendência"],
      ["Indicadores", "Orçamentos aprovados", String(initialData.approvedQuotes), "Conversões aceitas no recorte"]
    ];

    for (const kpi of initialData.kpis) {
      rows.push(["KPIs", kpi.label, kpi.value, kpi.delta]);
    }
    for (const point of initialData.chartData) {
      rows.push([
        "Atendimentos x faturamento",
        point.day,
        `${point.atendimentos} atendimento(s)`,
        formatCurrency(point.faturamento)
      ]);
    }
    for (const point of initialData.appointmentTypeData) {
      rows.push(["Distribuição clínica", point.label, String(point.value), "Atendimentos no período"]);
    }
    for (const point of initialData.quoteStatusData) {
      rows.push(["Pipeline comercial", point.label, String(point.value), "Orçamentos no recorte"]);
    }
    for (const point of initialData.quoteValueData) {
      rows.push(["Valor por etapa", point.label, formatCurrency(point.value), "Carteira financeira"]);
    }
    for (const appointment of initialData.upcomingAppointments) {
      rows.push([
        "Próximos agendamentos",
        appointment.petName,
        `${appointment.time} • ${appointment.type}`,
        `${appointment.tutorName} • ${appointment.professional}`
      ]);
    }
    for (const registration of initialData.recentRegistrations) {
      rows.push(["Últimos cadastros", registration.name, registration.pet, registration.createdAt]);
    }

    return rows;
  }

  function buildOverviewDefinition(generatedAt: Date) {
    const timestamp = buildExportTimestamp(generatedAt);
    return {
      filenameBase: `painel-operacional-${initialData.activeRange.exportSlug}-${timestamp}`,
      sheetName: "Painel operacional",
      title: "Painel operacional consolidado",
      subtitle: `Período selecionado: ${initialData.activeRange.stamp}`,
      reportLabel: "Relatório gerencial",
      leadText:
        "Visão consolidada de atendimento, comercial e financeiro da unidade, pronta para compartilhamento executivo.",
      meta: buildMeta(generatedAt, [{ label: "Situação", value: initialData.syncMessage }]),
      sections: [
        clinicSection,
        {
          title: "Escopo do relatório",
          lines: [
            `Recorte ativo: ${initialData.activeRange.label}`,
            `Faixa considerada: ${initialData.activeRange.stamp}`,
            "Conteúdo: KPIs, agenda futura, cadastros recentes e indicadores comerciais.",
            "Origem: painel operacional consolidado."
          ]
        }
      ],
      headers: ["Seção", "Indicador", "Valor", "Detalhe"],
      rows: buildOverviewRows(),
      emptyMessage: "Nenhum dado disponível para exportação neste painel."
    };
  }

  function buildAppointmentsDefinition(generatedAt: Date) {
    const timestamp = buildExportTimestamp(generatedAt);
    return {
      filenameBase: `proximos-agendamentos-${timestamp}`,
      sheetName: "Próximos agendamentos",
      title: "Fila de próximos agendamentos",
      subtitle: `Estado atual da agenda em ${formatDateTime(generatedAt.toISOString())}`,
      reportLabel: "Relatório operacional",
      leadText:
        "Relação dos próximos horários da clínica para alinhamento rápido da equipe e conferência do fluxo.",
      meta: buildMeta(generatedAt, [
        { label: "Registros", value: String(initialData.upcomingAppointments.length) },
        { label: "Origem", value: "Fila atual da agenda" }
      ]),
      sections: [
        clinicSection,
        {
          title: "Escopo da fila",
          lines: [
            "Recorte: próximos horários disponíveis na operação.",
            `Total exportado: ${initialData.upcomingAppointments.length} registro(s).`,
            `Painel de referência: ${initialData.activeRange.stamp}`,
            "Observação: esta exportação reflete o estado atual da agenda futura."
          ]
        }
      ],
      headers: ["Pet", "Tutor", "Horário", "Tipo", "Profissional", "Destino"],
      rows: initialData.upcomingAppointments.map((appointment) => [
        appointment.petName,
        appointment.tutorName,
        appointment.time,
        appointment.type,
        appointment.professional,
        appointment.href
      ]),
      emptyMessage: "Nenhum agendamento futuro encontrado para exportação."
    };
  }

  function buildRegistrationsDefinition(generatedAt: Date) {
    const timestamp = buildExportTimestamp(generatedAt);
    return {
      filenameBase: `cadastros-clientes-${initialData.activeRange.exportSlug}-${timestamp}`,
      sheetName: "Cadastros recentes",
      title: "Últimos cadastros de clientes",
      subtitle: `Cadastros registrados em ${initialData.activeRange.stamp}`,
      reportLabel: "Relatório cadastral",
      leadText:
        "Base recente de clientes criada no recorte selecionado, pronta para conferência administrativa e acompanhamento comercial.",
      meta: buildMeta(generatedAt, [
        { label: "Registros", value: String(initialData.recentRegistrations.length) }
      ]),
      sections: [
        clinicSection,
        {
          title: "Escopo dos cadastros",
          lines: [
            `Período analisado: ${initialData.activeRange.stamp}`,
            `Total exportado: ${initialData.recentRegistrations.length} cadastro(s).`,
            "Conteúdo: cliente, pet vinculado, data do cadastro e destino interno.",
            "Origem: painel operacional da unidade."
          ]
        }
      ],
      headers: ["Cliente", "Pet", "Criado em", "Perfil"],
      rows: initialData.recentRegistrations.map((registration) => [
        registration.name,
        registration.pet,
        registration.createdAt,
        registration.href
      ]),
      emptyMessage: "Nenhum cadastro encontrado no período selecionado."
    };
  }

  async function exportPdf(
    definition: ReturnType<
      | typeof buildOverviewDefinition
      | typeof buildAppointmentsDefinition
      | typeof buildRegistrationsDefinition
    >,
    successMessage: string,
    errorMessage: string
  ) {
    if (typeof window === "undefined") return;

    setExportStatus(null);

    try {
      const { exportBrandedTablePdf } = await import("@/lib/pdf-export");
      await exportBrandedTablePdf({
        filename: `${definition.filenameBase}.pdf`,
        clinicName: exportProfile.clinicName,
        title: definition.title,
        subtitle: definition.subtitle,
        reportLabel: definition.reportLabel,
        leadText: definition.leadText,
        author: exportProfile.generatedBy,
        meta: definition.meta,
        sections: definition.sections,
        headers: definition.headers,
        rows: definition.rows,
        emptyMessage: definition.emptyMessage
      });
      setExportStatus({ tone: "neutral", message: successMessage });
    } catch (error) {
      console.error(error);
      setExportStatus({ tone: "error", message: errorMessage });
    }
  }

  async function exportSpreadsheet(
    definition: ReturnType<
      | typeof buildOverviewDefinition
      | typeof buildAppointmentsDefinition
      | typeof buildRegistrationsDefinition
    >,
    successMessage: string,
    errorMessage: string
  ) {
    if (typeof window === "undefined") return;

    setExportStatus(null);

    try {
      const { exportBrandedSpreadsheet } = await import("@/lib/spreadsheet-export");
      exportBrandedSpreadsheet({
        filename: `${definition.filenameBase}.xls`,
        clinicName: exportProfile.clinicName,
        title: definition.title,
        subtitle: definition.subtitle,
        reportLabel: definition.reportLabel,
        leadText: definition.leadText,
        author: exportProfile.generatedBy,
        sheetName: definition.sheetName,
        meta: definition.meta,
        sections: definition.sections,
        headers: definition.headers,
        rows: definition.rows,
        emptyMessage: definition.emptyMessage
      });
      setExportStatus({ tone: "neutral", message: successMessage });
    } catch (error) {
      console.error(error);
      setExportStatus({ tone: "error", message: errorMessage });
    }
  }

  async function handleExportDashboardPdf() {
    if (initialData.syncState !== "sincronizado") return;
    await exportPdf(
      buildOverviewDefinition(new Date()),
      "PDF do painel operacional preparado com o cabeçalho institucional da clínica.",
      "Não foi possível gerar o PDF do painel operacional."
    );
  }

  async function handleExportDashboardSpreadsheet() {
    if (initialData.syncState !== "sincronizado") return;
    await exportSpreadsheet(
      buildOverviewDefinition(new Date()),
      "Arquivo Excel do painel operacional preparado com o padrão institucional da clínica.",
      "Não foi possível gerar o arquivo Excel do painel operacional."
    );
  }

  async function handleExportAppointmentsPdf() {
    if (initialData.syncState !== "sincronizado") return;
    await exportPdf(
      buildAppointmentsDefinition(new Date()),
      "PDF da fila de próximos agendamentos preparado com o padrão institucional da clínica.",
      "Não foi possível gerar o PDF dos próximos agendamentos."
    );
  }

  async function handleExportAppointmentsSpreadsheet() {
    if (initialData.syncState !== "sincronizado") return;
    await exportSpreadsheet(
      buildAppointmentsDefinition(new Date()),
      "Arquivo Excel da fila de próximos agendamentos preparado com o padrão institucional da clínica.",
      "Não foi possível gerar o arquivo Excel dos próximos agendamentos."
    );
  }

  async function handleExportRegistrationsPdf() {
    if (initialData.syncState !== "sincronizado") return;
    await exportPdf(
      buildRegistrationsDefinition(new Date()),
      "PDF dos cadastros recentes preparado com o padrão institucional da clínica.",
      "Não foi possível gerar o PDF dos cadastros recentes."
    );
  }

  async function handleExportRegistrationsSpreadsheet() {
    if (initialData.syncState !== "sincronizado") return;
    await exportSpreadsheet(
      buildRegistrationsDefinition(new Date()),
      "Arquivo Excel dos cadastros recentes preparado com o padrão institucional da clínica.",
      "Não foi possível gerar o arquivo Excel dos cadastros recentes."
    );
  }

  const exportDropdown =
    initialData.syncState === "sincronizado" ? (
      <Dropdown
        trigger={
          <span className={styles.exportTrigger}>
            <Download size={15} /> Exportar dados
          </span>
        }
        items={[
          { id: "dashboard-overview-pdf", label: "Painel consolidado (.pdf)", onSelect: handleExportDashboardPdf },
          { id: "dashboard-overview-xls", label: "Painel consolidado (.xls)", onSelect: handleExportDashboardSpreadsheet },
          { id: "dashboard-appointments-pdf", label: "Próximos agendamentos (.pdf)", onSelect: handleExportAppointmentsPdf },
          { id: "dashboard-appointments-xls", label: "Próximos agendamentos (.xls)", onSelect: handleExportAppointmentsSpreadsheet },
          { id: "dashboard-registrations-pdf", label: "Últimos cadastros (.pdf)", onSelect: handleExportRegistrationsPdf },
          { id: "dashboard-registrations-xls", label: "Últimos cadastros (.xls)", onSelect: handleExportRegistrationsSpreadsheet }
        ]}
      />
    ) : (
      <Button type="button" variant="secondary" disabled>
        <Download size={15} /> Exportar dados
      </Button>
    );

  const controlsSection = (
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
              <Tabs
                value={period}
                onChange={handlePeriodChange}
                options={[
                  { value: "today", label: "Hoje" },
                  { value: "week", label: "7 dias" },
                  { value: "month", label: "Este mês" },
                  { value: "custom", label: "Personalizado" }
                ]}
              />
              {period === "custom" ? (
                <div className={styles.customRangeGrid}>
                  <Input
                    id="dashboard-range-start"
                    type="date"
                    label="Data inicial"
                    value={customStartInput}
                    onChange={(event) => setCustomStartInput(event.target.value)}
                  />
                  <Input
                    id="dashboard-range-end"
                    type="date"
                    label="Data final"
                    value={customEndInput}
                    onChange={(event) => setCustomEndInput(event.target.value)}
                  />
                  <div className={styles.customRangeActions}>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={applyCustomRange}
                      disabled={Boolean(customRangeError) || !hasPendingCustomRange || isPending}
                    >
                      <CalendarRange size={15} /> Aplicar período
                    </Button>
                    {customRangeError ? (
                      <p className={styles.controlHintError}>{customRangeError}</p>
                    ) : hasPendingCustomRange ? (
                      <p className={styles.controlHint}>Há alterações de período ainda não aplicadas.</p>
                    ) : (
                      <p className={styles.controlHint}>Período personalizado aplicado ao painel.</p>
                    )}
                  </div>
                </div>
              ) : (
                <p className={styles.controlHint}>
                  O período selecionado atualiza KPIs, gráficos e os últimos cadastros da tela.
                </p>
              )}
              <div className={styles.periodSummary}>
                <span className={styles.periodSummaryLabel}>Período selecionado</span>
                <strong>{initialData.activeRange.stamp}</strong>
              </div>
            </div>

            <div className={styles.controlBlock}>
              <p className={styles.controlLabel}>Exportação</p>
              <div className={styles.exportActions}>{exportDropdown}</div>
              {exportStatus ? (
                <p className={exportStatus.tone === "error" ? styles.controlHintError : styles.controlHint}>
                  {exportStatus.message}
                </p>
              ) : (
                <p className={styles.controlHint}>
                  O painel consolidado e os cadastros respeitam o período selecionado. A fila de próximos agendamentos exporta o estado atual.
                </p>
              )}
            </div>
          </div>
        </CardBody>
      </Card>
    </section>
  );

  const kpiSection = (
    <section className={styles.kpiGrid}>
      {initialData.kpis.map((kpi) => (
        <article key={kpi.id} className={`${styles.kpiTile} ${toneClass(kpi.tone)}`}>
          <p className={styles.kpiLabel}>{kpi.label}</p>
          <p className={styles.kpiValue}>{kpi.value}</p>
          <p className={styles.kpiDelta}>{kpi.delta}</p>
        </article>
      ))}
    </section>
  );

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

      <MobilePageActions
        primaryAction={
          <Button type="button" onClick={() => router.push("/agenda?novo=1")}>
            <Plus size={15} /> Novo agendamento
          </Button>
        }
        secondaryActions={[exportDropdown]}
      />

      {initialData.syncState !== "sincronizado" ? (
        <div className={styles.syncRow}>
          <Badge variant={initialData.syncState === "erro" ? "red" : "gray"}>{initialData.syncMessage}</Badge>
        </div>
      ) : null}

      {isMobile ? (
        <>
          {kpiSection}
          {controlsSection}
        </>
      ) : (
        <>
          {controlsSection}
          {kpiSection}
        </>
      )}

      <section className={styles.analyticsSection}>
        <Card>
          <CardHeader
            title="Radar operacional"
            description="Gráficos centralizados com leitura real da agenda e do comercial."
            actions={<Tabs value={analyticsTab} onChange={(value) => setAnalyticsTab(value as AnalyticsTab)} options={[{ value: "operacao", label: "Operação" }, { value: "comercial", label: "Comercial" }]} />}
          />
          <CardBody>
            {!analyticsReady ? (
              <div className={styles.analyticsGrid}>
                <article className={styles.analyticsPanel}>
                  <div className={styles.analyticsHeader}>
                    <p className={styles.analyticsEyebrow}>Resumo visual</p>
                    <h3 className={styles.analyticsTitle}>Preparando gráficos</h3>
                    <p className={styles.analyticsText}>Os indicadores entram logo após a primeira renderização da tela.</p>
                  </div>
                  <div className={styles.chartLoading}>Carregando gráficos...</div>
                </article>
              </div>
            ) : analyticsTab === "operacao" ? (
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
