"use client";

import { CalendarRange, Download, Plus } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, Button, Card, CardBody, CardHeader, Dropdown, Input, Tabs } from "@/components/ui";
import { ACTIVE_CLINIC_COOKIE } from "@/lib/active-clinic";
import { createProfessionalNameMap, formatProfessionalName, listClinicProfessionals } from "@/lib/professionals";
import { buildCsvContent } from "@/lib/schedule-export";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./dashboard.module.css";

type PeriodFilter = "today" | "week" | "month" | "custom";
type SyncState = "carregando" | "sincronizado" | "erro";
type Tone = "blue" | "green" | "orange" | "red";
type AnalyticsTab = "operacao" | "comercial";
type SupabaseRelation<T> = T | T[] | null;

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
  start: Date;
  end: Date;
  startIso: string;
  endIso: string;
  label: string;
  stamp: string;
  exportSlug: string;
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

interface AppointmentPeriodRow {
  id: string;
  status: string;
  scheduled_start: string;
  appointment_type: string | null;
}

interface UpcomingAppointmentRow {
  id: string;
  customer_id: string | null;
  appointment_type: string;
  status: string;
  scheduled_start: string;
  professional_id: string | null;
  pets: SupabaseRelation<{ name: string }>;
  customers: SupabaseRelation<{ full_name: string }>;
}

interface QuoteRow {
  id: string;
  total: number | string | null;
  status: string;
  created_at: string;
}

interface CustomerRow {
  id: string;
  full_name: string;
  created_at: string;
}

interface PetRow {
  customer_id: string;
  name: string;
  created_at: string;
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

const appointmentTypeLabel: Record<string, string> = {
  consultation: "Consulta",
  vaccine: "Vacina",
  exam: "Exame",
  surgery: "Cirurgia",
  grooming: "Banho e tosa"
};

function toneClass(tone: Tone) {
  if (tone === "blue") return styles.toneBlue;
  if (tone === "green") return styles.toneGreen;
  if (tone === "orange") return styles.toneOrange;
  return styles.toneRed;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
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

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(date);
}

function formatHour(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--:--";
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}

function startOfDay(value: Date) {
  const result = new Date(value);
  result.setHours(0, 0, 0, 0);
  return result;
}

function endOfDay(value: Date) {
  const result = new Date(value);
  result.setHours(23, 59, 59, 999);
  return result;
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(value);
}

function toDateInputValue(value: Date) {
  return value.toISOString().slice(0, 10);
}

function parseDateInputValue(value: string) {
  if (!value) return null;
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function dateKey(value: string) {
  return value.slice(0, 10);
}

function buildActiveRange(period: PeriodFilter, customRange: { start: string; end: string }): ActiveRange {
  const now = new Date();
  const today = startOfDay(now);

  if (period === "today") {
    return {
      start: today,
      end: now,
      startIso: today.toISOString(),
      endIso: now.toISOString(),
      label: "Hoje",
      stamp: `Hoje, ${formatDate(now)}`,
      exportSlug: `hoje-${toDateInputValue(now)}`
    };
  }

  if (period === "week") {
    const start = new Date(today);
    start.setDate(start.getDate() - 6);
    return {
      start,
      end: now,
      startIso: start.toISOString(),
      endIso: now.toISOString(),
      label: "Últimos 7 dias",
      stamp: `${formatDate(start)} até ${formatDate(now)}`,
      exportSlug: `ultimos-7-dias-${toDateInputValue(start)}-${toDateInputValue(now)}`
    };
  }

  if (period === "month") {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    return {
      start,
      end: now,
      startIso: start.toISOString(),
      endIso: now.toISOString(),
      label: "Mês atual",
      stamp: `${formatDate(start)} até ${formatDate(now)}`,
      exportSlug: `mes-atual-${toDateInputValue(start)}-${toDateInputValue(now)}`
    };
  }

  const parsedStart = parseDateInputValue(customRange.start) ?? today;
  const parsedEnd = parseDateInputValue(customRange.end) ?? now;
  const orderedStart = parsedStart <= parsedEnd ? parsedStart : parsedEnd;
  const orderedEnd = parsedEnd >= parsedStart ? parsedEnd : parsedStart;
  const start = startOfDay(orderedStart);
  const end = endOfDay(orderedEnd);

  return {
    start,
    end,
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    label: "Período personalizado",
    stamp: `${formatDate(orderedStart)} até ${formatDate(orderedEnd)}`,
    exportSlug: `personalizado-${toDateInputValue(orderedStart)}-${toDateInputValue(orderedEnd)}`
  };
}

function quoteStatusLabel(value: string) {
  if (value === "draft") return "Rascunho";
  if (value === "sent") return "Enviado";
  if (value === "approved") return "Aceito";
  if (value === "converted") return "Convertido";
  if (value === "rejected") return "Rejeitado";
  return "Outro";
}

function buildCustomerProfileHref(customerId: string) {
  return `/clientes/${encodeURIComponent(customerId)}`;
}

function buildAgendaDateHref(value: string) {
  return `/agenda?data=${encodeURIComponent(dateKey(value))}`;
}

function readCookieValue(name: string) {
  if (typeof document === "undefined") {
    return null;
  }

  const cookie = document.cookie
    .split(";")
    .map((chunk) => chunk.trim())
    .find((chunk) => chunk.startsWith(`${name}=`));

  if (!cookie) {
    return null;
  }

  const value = cookie.slice(name.length + 1);
  return value ? decodeURIComponent(value) : null;
}

function buildDayBuckets(start: Date, end: Date) {
  const formatter = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit"
  });

  const buckets: ChartPoint[] = [];
  const cursor = startOfDay(start);
  const finish = startOfDay(end);

  while (cursor <= finish) {
    const key = cursor.toISOString().slice(0, 10);
    buckets.push({
      key,
      day: formatter.format(cursor),
      atendimentos: 0,
      faturamento: 0
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return buckets;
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

export default function DashboardPage() {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [resolvedClinicId, setResolvedClinicId] = useState<string | null>(null);
  const [period, setPeriod] = useState<PeriodFilter>("today");
  const [analyticsTab, setAnalyticsTab] = useState<AnalyticsTab>("operacao");
  const [kpis, setKpis] = useState<KpiTile[]>([]);
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [appointmentTypeData, setAppointmentTypeData] = useState<DistributionPoint[]>([]);
  const [quoteStatusData, setQuoteStatusData] = useState<DistributionPoint[]>([]);
  const [quoteValueData, setQuoteValueData] = useState<DistributionPoint[]>([]);
  const [upcomingAppointments, setUpcomingAppointments] = useState<UpcomingAppointment[]>([]);
  const [recentRegistrations, setRecentRegistrations] = useState<RecentRegistration[]>([]);
  const [pendingToday, setPendingToday] = useState(0);
  const [overdueVaccinations, setOverdueVaccinations] = useState(0);
  const [approvedQuotes, setApprovedQuotes] = useState(0);
  const [syncState, setSyncState] = useState<SyncState>("carregando");
  const [syncMessage, setSyncMessage] = useState("Carregando painel...");
  const [customStartInput, setCustomStartInput] = useState(() =>
    toDateInputValue(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  );
  const [customEndInput, setCustomEndInput] = useState(() => toDateInputValue(new Date()));
  const [appliedCustomRange, setAppliedCustomRange] = useState(() => ({
    start: toDateInputValue(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
    end: toDateInputValue(new Date())
  }));

  const activeRange = useMemo(
    () => buildActiveRange(period, appliedCustomRange),
    [appliedCustomRange, period]
  );

  const customRangeError = useMemo(() => {
    const start = parseDateInputValue(customStartInput);
    const end = parseDateInputValue(customEndInput);
    if (!start || !end) {
      return "Selecione a data inicial e a data final.";
    }
    if (start > end) {
      return "A data inicial não pode ser maior que a data final.";
    }
    return null;
  }, [customEndInput, customStartInput]);

  const hasPendingCustomRange =
    customStartInput !== appliedCustomRange.start || customEndInput !== appliedCustomRange.end;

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
    if (syncState !== "sincronizado") return;

    const generatedAt = new Date();
    const rows: string[][] = [
      ["Resumo", "Período", activeRange.label, activeRange.stamp, "", ""],
      ["Resumo", "Status da sincronização", syncMessage, "", "", ""],
      ["Resumo", "Exportado em", formatDateTime(generatedAt.toISOString()), "", "", ""],
      ["Indicadores", "Agendamentos aguardando check-in", String(pendingToday), "", "", ""],
      ["Indicadores", "Vacinas atrasadas", String(overdueVaccinations), "", "", ""],
      ["Indicadores", "Orçamentos aprovados", String(approvedQuotes), "", "", ""]
    ];

    for (const kpi of kpis) {
      rows.push(["KPIs", kpi.label, kpi.value, kpi.delta, kpi.tone, ""]);
    }

    for (const point of chartData) {
      rows.push([
        "Atendimentos e faturamento",
        point.day,
        String(point.atendimentos),
        formatCurrency(point.faturamento),
        "",
        ""
      ]);
    }

    for (const point of appointmentTypeData) {
      rows.push([
        "Distribuição de atendimentos",
        point.label,
        String(point.value),
        "",
        "",
        ""
      ]);
    }

    for (const point of quoteStatusData) {
      rows.push(["Pipeline comercial", point.label, String(point.value), "", "", ""]);
    }

    for (const point of quoteValueData) {
      rows.push(["Valor por etapa", point.label, formatCurrency(point.value), "", "", ""]);
    }

    for (const appointment of upcomingAppointments) {
      rows.push([
        "Próximos agendamentos",
        appointment.petName,
        appointment.tutorName,
        appointment.time,
        appointment.type,
        appointment.professional
      ]);
    }

    for (const registration of recentRegistrations) {
      rows.push([
        "Últimos cadastros",
        registration.name,
        registration.pet,
        registration.createdAt,
        "",
        ""
      ]);
    }

    downloadCsvFile(
      `painel-operacional-${activeRange.exportSlug}.csv`,
      ["Seção", "Item", "Detalhe 1", "Detalhe 2", "Detalhe 3", "Detalhe 4"],
      rows
    );
  }

  function handleExportAppointments() {
    if (syncState !== "sincronizado") return;

    const rows = upcomingAppointments.map((appointment) => [
      appointment.petName,
      appointment.tutorName,
      appointment.time,
      appointment.type,
      appointment.professional,
      appointment.href
    ]);

    downloadCsvFile(
      `proximos-agendamentos-fila-atual-${toDateInputValue(new Date())}.csv`,
      ["Pet", "Tutor", "Horário", "Tipo", "Profissional", "Link"],
      rows
    );
  }

  function handleExportRegistrations() {
    if (syncState !== "sincronizado") return;

    const rows = recentRegistrations.map((registration) => [
      registration.name,
      registration.pet,
      registration.createdAt,
      registration.href
    ]);

    downloadCsvFile(
      `cadastros-${activeRange.exportSlug}.csv`,
      ["Cliente", "Pet", "Criado em", "Perfil"],
      rows
    );
  }

  function applyCustomRange() {
    if (customRangeError) return;

    setAppliedCustomRange({
      start: customStartInput,
      end: customEndInput
    });
  }

  useEffect(() => {
    let alive = true;

    async function resolveClinicId() {
      if (!supabase) {
        if (!alive) return;
        setResolvedClinicId(null);
        setSyncState("erro");
        setSyncMessage(
          "Integração de dados não configurada. Defina as variáveis de ambiente para carregar o painel."
        );
        return;
      }

      const {
        data: { user },
        error: userError
      } = await supabase.auth.getUser();

      if (!alive) return;

      if (userError || !user) {
        setResolvedClinicId(null);
        setSyncState("erro");
        setSyncMessage("Sessão não encontrada. Faça login para acessar o painel.");
        return;
      }

      const cookieClinicId = readCookieValue(ACTIVE_CLINIC_COOKIE);
      const { data: memberships, error: membershipError } = await supabase
        .from("clinic_memberships")
        .select("clinic_id")
        .eq("user_id", user.id)
        .eq("status", "active")
        .limit(20);

      if (!alive) return;

      const activeMembership =
        memberships?.find((membership) => membership.clinic_id === cookieClinicId) ??
        memberships?.[0] ??
        null;

      if (membershipError || !activeMembership?.clinic_id) {
        setResolvedClinicId(null);
        setSyncState("erro");
        setSyncMessage(
          "Usuário sem vínculo ativo com a clínica. Solicite liberação ao administrador."
        );
        return;
      }

      setResolvedClinicId(activeMembership.clinic_id);
    }

    void resolveClinicId();

    return () => {
      alive = false;
    };
  }, [supabase]);

  useEffect(() => {
    let alive = true;

    async function loadDashboard() {
      if (!supabase) {
        if (!alive) return;
        setKpis([]);
        setChartData([]);
        setAppointmentTypeData([]);
        setQuoteStatusData([]);
        setQuoteValueData([]);
        setUpcomingAppointments([]);
        setRecentRegistrations([]);
        setPendingToday(0);
        setOverdueVaccinations(0);
        setApprovedQuotes(0);
        setSyncState("erro");
        setSyncMessage(
          "Integração de dados não configurada. Defina as variáveis de ambiente para carregar o painel."
        );
        return;
      }

      if (!resolvedClinicId) {
        return;
      }

      setSyncState("carregando");
      setSyncMessage("Carregando painel...");
      const now = new Date();
      const startIso = activeRange.startIso;
      const endIso = activeRange.endIso;
      const start = new Date(startIso);
      const end = new Date(endIso);
      const nowIso = now.toISOString();
      const todayStart = startOfDay(now).toISOString();
      const tomorrowStart = new Date(startOfDay(now));
      tomorrowStart.setDate(tomorrowStart.getDate() + 1);
      const tomorrowIso = tomorrowStart.toISOString();

      const [
        appointmentsPeriodResult,
        upcomingResult,
        quotesResult,
        customersPeriodResult,
        recentCustomersResult,
        overdueVaccinationsResult,
        todayPendingResult,
        professionalRows
      ] = await Promise.all([
        supabase
          .from("appointments")
          .select("id, status, scheduled_start, appointment_type")
          .eq("clinic_id", resolvedClinicId)
          .gte("scheduled_start", startIso)
          .lte("scheduled_start", endIso)
          .limit(2500),
        supabase
          .from("appointments")
          .select(
            "id, customer_id, appointment_type, status, scheduled_start, professional_id, pets!appointments_pet_clinic_fk(name), customers(full_name)"
          )
          .eq("clinic_id", resolvedClinicId)
          .gte("scheduled_start", nowIso)
          .order("scheduled_start", { ascending: true })
          .limit(6),
        supabase
          .from("quotes")
          .select("id, total, status, created_at")
          .eq("clinic_id", resolvedClinicId)
          .gte("created_at", startIso)
          .lte("created_at", endIso)
          .limit(2500),
        supabase
          .from("customers")
          .select("id, full_name, created_at")
          .eq("clinic_id", resolvedClinicId)
          .gte("created_at", startIso)
          .lte("created_at", endIso)
          .limit(2500),
        supabase
          .from("customers")
          .select("id, full_name, created_at")
          .eq("clinic_id", resolvedClinicId)
          .gte("created_at", startIso)
          .lte("created_at", endIso)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("vaccinations")
          .select("id", { count: "exact", head: true })
          .eq("clinic_id", resolvedClinicId)
          .eq("status", "overdue"),
        supabase
          .from("appointments")
          .select("id", { count: "exact", head: true })
          .eq("clinic_id", resolvedClinicId)
          .eq("status", "scheduled")
          .gte("scheduled_start", todayStart)
          .lt("scheduled_start", tomorrowIso),
        listClinicProfessionals(supabase, resolvedClinicId)
      ]);

      if (!alive) return;

      if (
        appointmentsPeriodResult.error ||
        upcomingResult.error ||
        quotesResult.error ||
        customersPeriodResult.error ||
        recentCustomersResult.error ||
        overdueVaccinationsResult.error ||
        todayPendingResult.error
      ) {
        setSyncState("erro");
        setSyncMessage("Falha ao carregar os dados do painel.");
        return;
      }

      const appointmentsPeriod = (appointmentsPeriodResult.data ?? []) as AppointmentPeriodRow[];
      const upcomingRows = (upcomingResult.data ?? []) as UpcomingAppointmentRow[];
      const quotes = (quotesResult.data ?? []) as QuoteRow[];
      const periodCustomers = (customersPeriodResult.data ?? []) as CustomerRow[];
      const recentCustomers = (recentCustomersResult.data ?? []) as CustomerRow[];
      const professionalNameMap = createProfessionalNameMap(professionalRows);

      const recentCustomerIds = recentCustomers.map((customer) => customer.id);
      let petsByCustomer = new Map<string, string>();

      if (recentCustomerIds.length > 0) {
        const { data: petsData, error: petsError } = await supabase
          .from("pets")
          .select("customer_id, name, created_at")
          .eq("clinic_id", resolvedClinicId)
          .in("customer_id", recentCustomerIds)
          .order("created_at", { ascending: false });

        if (!petsError) {
          const pets = (petsData ?? []) as PetRow[];
          petsByCustomer = pets.reduce((map, pet) => {
            if (!map.has(pet.customer_id)) {
              map.set(pet.customer_id, pet.name);
            }
            return map;
          }, new Map<string, string>());
        }
      }

      const approvedOrConvertedQuotes = quotes.filter(
        (quote) => quote.status === "approved" || quote.status === "converted"
      );
      const openQuotes = quotes.filter(
        (quote) => quote.status === "draft" || quote.status === "sent"
      );

      const totalRevenue = approvedOrConvertedQuotes.reduce(
        (sum, quote) => sum + toNumber(quote.total),
        0
      );
      const openQuotesTotal = openQuotes.reduce((sum, quote) => sum + toNumber(quote.total), 0);
      const inProgressCount = appointmentsPeriod.filter(
        (appointment) => appointment.status === "in_progress"
      ).length;
      const approvedCount = quotes.filter((quote) => quote.status === "approved").length;

      const periodKpis: KpiTile[] = [
        {
          id: "atendimentos",
          label: "Atendimentos no período",
          value: String(appointmentsPeriod.length),
          delta: `${inProgressCount} em andamento`,
          tone: "blue"
        },
        {
          id: "faturamento",
          label: "Faturamento aceito",
          value: formatCurrency(totalRevenue),
          delta: `${approvedOrConvertedQuotes.length} orçamentos convertidos ou aceitos`,
          tone: "green"
        },
        {
          id: "novos-clientes",
          label: "Novos clientes",
          value: String(periodCustomers.length),
          delta: "Cadastros no período selecionado",
          tone: "orange"
        },
        {
          id: "orcamentos-abertos",
          label: "Orçamentos em aberto",
          value: String(openQuotes.length),
          delta: `Total em aberto: ${formatCurrency(openQuotesTotal)}`,
          tone: "red"
        }
      ];

      const buckets = buildDayBuckets(start, end);
      const chartByDay = new Map<string, ChartPoint>();
      for (const bucket of buckets) {
        chartByDay.set(bucket.key, { ...bucket });
      }

      for (const appointment of appointmentsPeriod) {
        const key = dateKey(appointment.scheduled_start);
        const point = chartByDay.get(key);
        if (!point) continue;
        point.atendimentos += 1;
      }

      for (const quote of approvedOrConvertedQuotes) {
        const key = dateKey(quote.created_at);
        const point = chartByDay.get(key);
        if (!point) continue;
        point.faturamento += toNumber(quote.total);
      }

      const appointmentTypeOrder = [
        "consultation",
        "vaccine",
        "exam",
        "surgery",
        "grooming"
      ];
      const appointmentTypeCounts = appointmentsPeriod.reduce((map, appointment) => {
        const type = appointment.appointment_type ?? "other";
        map.set(type, (map.get(type) ?? 0) + 1);
        return map;
      }, new Map<string, number>());
      const appointmentMix = appointmentTypeOrder.map((type) => ({
        label: appointmentTypeLabel[type] ?? "Atendimento",
        value: appointmentTypeCounts.get(type) ?? 0
      }));

      const quoteStatusOrder = ["draft", "sent", "approved", "converted", "rejected"];
      const quoteStatusCounts = quotes.reduce((map, quote) => {
        map.set(quote.status, (map.get(quote.status) ?? 0) + 1);
        return map;
      }, new Map<string, number>());
      const quoteStatusTotals = quotes.reduce((map, quote) => {
        map.set(quote.status, (map.get(quote.status) ?? 0) + toNumber(quote.total));
        return map;
      }, new Map<string, number>());
      const quotePipeline = quoteStatusOrder.map((status) => ({
        label: quoteStatusLabel(status),
        value: quoteStatusCounts.get(status) ?? 0
      }));
      const quoteValuePipeline = quoteStatusOrder.map((status) => ({
        label: quoteStatusLabel(status),
        value: quoteStatusTotals.get(status) ?? 0
      }));

      const upcomingList: UpcomingAppointment[] = upcomingRows.map((row) => {
        const pet = firstRelationItem(row.pets);
        const customer = firstRelationItem(row.customers);
        const href = row.customer_id
          ? buildCustomerProfileHref(row.customer_id)
          : buildAgendaDateHref(row.scheduled_start);
        return {
          id: row.id,
          petName: pet?.name ?? "Pet não identificado",
          tutorName: customer?.full_name ?? "Tutor não identificado",
          time: formatHour(row.scheduled_start),
          type: appointmentTypeLabel[row.appointment_type] ?? "Atendimento",
          professional: formatProfessionalName(row.professional_id, professionalNameMap),
          href
        };
      });

      const recentList: RecentRegistration[] = recentCustomers.map((customer) => ({
        id: customer.id,
        name: customer.full_name,
        pet: petsByCustomer.get(customer.id) ?? "Sem pet vinculado",
        createdAt: formatDateTime(customer.created_at),
        href: buildCustomerProfileHref(customer.id)
      }));

      setKpis(periodKpis);
      setChartData(Array.from(chartByDay.values()));
      setAppointmentTypeData(appointmentMix);
      setQuoteStatusData(quotePipeline);
      setQuoteValueData(quoteValuePipeline);
      setUpcomingAppointments(upcomingList);
      setRecentRegistrations(recentList);
      setPendingToday(todayPendingResult.count ?? 0);
      setOverdueVaccinations(overdueVaccinationsResult.count ?? 0);
      setApprovedQuotes(approvedCount);
      setSyncState("sincronizado");
      setSyncMessage("Painel atualizado.");
    }

    void loadDashboard();

    return () => {
      alive = false;
    };
  }, [activeRange.endIso, activeRange.startIso, resolvedClinicId, supabase]);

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

      {syncState !== "sincronizado" ? (
        <div className={styles.syncRow}>
          <Badge variant={syncState === "erro" ? "red" : "gray"}>{syncMessage}</Badge>
        </div>
      ) : null}

      <section className={styles.controlsSection}>
        <Card>
          <CardHeader
            title="Período e exportação"
            description="Escolha rapidamente a janela de análise e exporte os dados visíveis com clareza."
            actions={<Badge variant="gray">{activeRange.label}</Badge>}
          />
          <CardBody>
            <div className={styles.controlsGrid}>
              <div className={styles.controlBlock}>
                <p className={styles.controlLabel}>Período de visualização</p>
                <Tabs
                  value={period}
                  onChange={(value) => setPeriod(value as PeriodFilter)}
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
                        disabled={Boolean(customRangeError) || !hasPendingCustomRange}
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
                  <strong>{activeRange.stamp}</strong>
                </div>
              </div>

              <div className={styles.controlBlock}>
                <p className={styles.controlLabel}>Exportação</p>
                <div className={styles.exportActions}>
                  {syncState === "sincronizado" ? (
                    <Dropdown
                      trigger={
                        <span className={styles.exportTrigger}>
                          <Download size={15} /> Exportar dados
                        </span>
                      }
                      items={[
                        {
                          id: "dashboard-overview",
                          label: "Painel consolidado (.csv)",
                          onSelect: handleExportDashboard
                        },
                        {
                          id: "dashboard-appointments",
                          label: "Próximos agendamentos (.csv)",
                          onSelect: handleExportAppointments
                        },
                        {
                          id: "dashboard-registrations",
                          label: "Últimos cadastros (.csv)",
                          onSelect: handleExportRegistrations
                        }
                      ]}
                    />
                  ) : (
                    <Button type="button" variant="secondary" disabled>
                      <Download size={15} /> Exportar dados
                    </Button>
                  )}
                </div>
                <p className={styles.controlHint}>
                  O painel consolidado e os cadastros respeitam o período selecionado. A fila de próximos agendamentos exporta o estado atual.
                </p>
              </div>
            </div>
          </CardBody>
        </Card>
      </section>

      <section className={styles.kpiGrid}>
        {kpis.map((kpi) => (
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
            actions={
              <Tabs
                value={analyticsTab}
                onChange={(value) => setAnalyticsTab(value as AnalyticsTab)}
                options={[
                  { value: "operacao", label: "Operação" },
                  { value: "comercial", label: "Comercial" }
                ]}
              />
            }
          />
          <CardBody>
            {analyticsTab === "operacao" ? (
              <div className={styles.analyticsGrid}>
                <article className={styles.analyticsPanel}>
                  <div className={styles.analyticsHeader}>
                    <p className={styles.analyticsEyebrow}>Volume diário</p>
                    <h3 className={styles.analyticsTitle}>Atendimentos x faturamento aceito</h3>
                    <p className={styles.analyticsText}>
                      Comparativo diário com eixos separados para manter a leitura estável.
                    </p>
                  </div>
                  <div className={styles.analyticsChartWrap}>
                    <OperationalChart data={chartData} />
                  </div>
                </article>

                <article className={styles.analyticsPanel}>
                  <div className={styles.analyticsHeader}>
                    <p className={styles.analyticsEyebrow}>Mix clínico</p>
                    <h3 className={styles.analyticsTitle}>Distribuição por tipo de atendimento</h3>
                    <p className={styles.analyticsText}>
                      Mostra em quais frentes a demanda do período está concentrada.
                    </p>
                  </div>
                  <div className={styles.analyticsChartWrap}>
                    <MetricBarChart
                      data={appointmentTypeData}
                      color="#2274e5"
                      name="Atendimentos"
                      valueFormatter={(value) => `${value} atendimento(s)`}
                      tickFormatter={formatCompactNumber}
                    />
                  </div>
                </article>
              </div>
            ) : (
              <div className={styles.analyticsGrid}>
                <article className={styles.analyticsPanel}>
                  <div className={styles.analyticsHeader}>
                    <p className={styles.analyticsEyebrow}>Pipeline</p>
                    <h3 className={styles.analyticsTitle}>Orçamentos por status</h3>
                    <p className={styles.analyticsText}>
                      Ajuda a identificar concentração em rascunho, envio e conversão.
                    </p>
                  </div>
                  <div className={styles.analyticsChartWrap}>
                    <MetricBarChart
                      data={quoteStatusData}
                      color="#c4811f"
                      name="Orçamentos"
                      valueFormatter={(value) => `${value} orçamento(s)`}
                      tickFormatter={formatCompactNumber}
                    />
                  </div>
                </article>

                <article className={styles.analyticsPanel}>
                  <div className={styles.analyticsHeader}>
                    <p className={styles.analyticsEyebrow}>Valor acumulado</p>
                    <h3 className={styles.analyticsTitle}>Valor financeiro por etapa</h3>
                    <p className={styles.analyticsText}>
                      Separa o valor da carteira em aberto, aceito, convertido e rejeitado.
                    </p>
                  </div>
                  <div className={styles.analyticsChartWrap}>
                    <MetricBarChart
                      data={quoteValueData}
                      color="#12a05e"
                      name="Valor"
                      valueFormatter={formatCurrency}
                      tickFormatter={formatCompactCurrency}
                    />
                  </div>
                </article>
              </div>
            )}
          </CardBody>
        </Card>
      </section>

      <section className={`${styles.contentGrid} ${styles.singleColumn}`}>
        <Card>
          <CardHeader
            title="Próximos agendamentos"
            description="Fila operacional para os próximos horários."
            actions={<Badge variant="blue">Agenda</Badge>}
          />
          <CardBody>
            <div className={styles.listStack}>
              {upcomingAppointments.length === 0 ? (
                <article className={styles.listItem}>
                  <div className={styles.lineSecondary}>Nenhum agendamento futuro encontrado.</div>
                </article>
              ) : (
                upcomingAppointments.map((appointment) => (
                  <Link
                    key={appointment.id}
                    href={appointment.href}
                    className={`${styles.listItem} ${styles.listItemLink}`}
                    aria-label={`Abrir detalhes de ${appointment.tutorName}`}
                  >
                    <div className={styles.linePrimary}>
                      <strong>{appointment.petName}</strong>
                      <Badge variant="gray">{appointment.time}</Badge>
                    </div>
                    <div className={styles.lineSecondary}>
                      <span>{appointment.tutorName}</span>
                      <span>|</span>
                      <span>{appointment.type}</span>
                    </div>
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
          <CardHeader
            title="Últimos cadastros"
            description="Clientes cadastrados dentro do período selecionado."
          />
          <CardBody>
            <div className={styles.listStack}>
              {recentRegistrations.length === 0 ? (
                <article className={styles.listItem}>
                  <div className={styles.lineSecondary}>
                    Nenhum cadastro encontrado para o período selecionado.
                  </div>
                </article>
              ) : (
                recentRegistrations.map((registration) => (
                  <Link
                    key={registration.id}
                    href={registration.href}
                    className={`${styles.listItem} ${styles.listItemLink}`}
                    aria-label={`Abrir perfil de ${registration.name}`}
                  >
                    <div className={styles.linePrimary}>
                      <strong>{registration.name}</strong>
                      <span>{registration.createdAt}</span>
                    </div>
                    <div className={styles.lineSecondary}>Pet: {registration.pet}</div>
                  </Link>
                ))
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Resumo operacional"
            description="Indicadores críticos para ação imediata."
          />
          <CardBody>
            <div className={styles.listStack}>
              <article className={styles.listItem}>
                <div className={styles.linePrimary}>
                  <strong>{pendingToday}</strong>
                  <Badge variant="orange">Aguardando check-in</Badge>
                </div>
                <div className={styles.lineSecondary}>
                  Agendamentos de hoje ainda não iniciados
                </div>
              </article>
              <article className={styles.listItem}>
                <div className={styles.linePrimary}>
                  <strong>{overdueVaccinations}</strong>
                  <Badge variant="red">Vacinas atrasadas</Badge>
                </div>
                <div className={styles.lineSecondary}>
                  Pacientes com vacinação pendente
                </div>
              </article>
              <article className={styles.listItem}>
                <div className={styles.linePrimary}>
                  <strong>{approvedQuotes}</strong>
                  <Badge variant="green">Orçamentos aceitos</Badge>
                </div>
                <div className={styles.lineSecondary}>
                  Conversões aceitas no período selecionado
                </div>
              </article>
            </div>
          </CardBody>
        </Card>
      </section>
    </div>
  );
}
