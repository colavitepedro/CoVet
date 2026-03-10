"use client";

import { Download, Plus } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, Button, Card, CardBody, CardHeader, Select } from "@/components/ui";
import { ACTIVE_CLINIC_COOKIE } from "@/lib/active-clinic";
import { buildCsvContent } from "@/lib/schedule-export";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./dashboard.module.css";

type PeriodFilter = "today" | "week" | "month";
type SyncState = "carregando" | "sincronizado" | "erro";
type Tone = "blue" | "green" | "orange" | "red";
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

interface UpcomingAppointment {
  id: string;
  petName: string;
  tutorName: string;
  time: string;
  type: string;
  professional: string;
}

interface RecentRegistration {
  id: string;
  name: string;
  pet: string;
  createdAt: string;
}

interface AppointmentPeriodRow {
  id: string;
  status: string;
  scheduled_start: string;
}

interface UpcomingAppointmentRow {
  id: string;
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

function periodStart(period: PeriodFilter, now: Date) {
  const today = startOfDay(now);
  if (period === "today") {
    return today;
  }
  if (period === "week") {
    const start = new Date(today);
    start.setDate(start.getDate() - 6);
    return start;
  }
  return new Date(today.getFullYear(), today.getMonth(), 1);
}

function dateKey(value: string) {
  return value.slice(0, 10);
}

function periodLabel(period: PeriodFilter) {
  if (period === "today") return "Hoje";
  if (period === "week") return "Últimos 7 dias";
  return "Mês atual";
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

export default function DashboardPage() {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [resolvedClinicId, setResolvedClinicId] = useState<string | null>(null);
  const [period, setPeriod] = useState<PeriodFilter>("today");
  const [kpis, setKpis] = useState<KpiTile[]>([]);
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [upcomingAppointments, setUpcomingAppointments] = useState<UpcomingAppointment[]>([]);
  const [recentRegistrations, setRecentRegistrations] = useState<RecentRegistration[]>([]);
  const [pendingToday, setPendingToday] = useState(0);
  const [overdueVaccinations, setOverdueVaccinations] = useState(0);
  const [approvedQuotes, setApprovedQuotes] = useState(0);
  const [syncState, setSyncState] = useState<SyncState>("carregando");
  const [syncMessage, setSyncMessage] = useState("Carregando painel...");

  function handleExportDashboard() {
    if (syncState !== "sincronizado") return;

    const generatedAt = new Date();
    const rows: string[][] = [
      ["Resumo", "Período", periodLabel(period), "", "", ""],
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

    const csv = buildCsvContent(
      ["Seção", "Item", "Detalhe 1", "Detalhe 2", "Detalhe 3", "Detalhe 4"],
      rows
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `painel-operacional-${period}-${generatedAt.toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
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
      const start = periodStart(period, now);
      const startIso = start.toISOString();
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
        todayPendingResult
      ] = await Promise.all([
        supabase
          .from("appointments")
          .select("id, status, scheduled_start")
          .eq("clinic_id", resolvedClinicId)
          .gte("scheduled_start", startIso)
          .lte("scheduled_start", nowIso)
          .limit(2500),
        supabase
          .from("appointments")
          .select(
            "id, appointment_type, status, scheduled_start, professional_id, pets!appointments_pet_clinic_fk(name), customers(full_name)"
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
          .lte("created_at", nowIso)
          .limit(2500),
        supabase
          .from("customers")
          .select("id, full_name, created_at")
          .eq("clinic_id", resolvedClinicId)
          .gte("created_at", startIso)
          .lte("created_at", nowIso)
          .limit(2500),
        supabase
          .from("customers")
          .select("id, full_name, created_at")
          .eq("clinic_id", resolvedClinicId)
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
          .lt("scheduled_start", tomorrowIso)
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

      const buckets = buildDayBuckets(start, now);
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

      const upcomingList: UpcomingAppointment[] = upcomingRows.map((row) => {
        const pet = firstRelationItem(row.pets);
        const customer = firstRelationItem(row.customers);
        return {
          id: row.id,
          petName: pet?.name ?? "Pet não identificado",
          tutorName: customer?.full_name ?? "Tutor não identificado",
          time: formatHour(row.scheduled_start),
          type: appointmentTypeLabel[row.appointment_type] ?? "Atendimento",
          professional: row.professional_id
            ? `Profissional ${row.professional_id.slice(0, 8)}`
            : "Sem profissional"
        };
      });

      const recentList: RecentRegistration[] = recentCustomers.map((customer) => ({
        id: customer.id,
        name: customer.full_name,
        pet: petsByCustomer.get(customer.id) ?? "Sem pet vinculado",
        createdAt: formatDateTime(customer.created_at)
      }));

      setKpis(periodKpis);
      setChartData(Array.from(chartByDay.values()));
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
  }, [period, resolvedClinicId, supabase]);

  return (
    <div className={styles.grid}>
      <PageHeader
        breadcrumbs={["CoVet", "Operação", "Dashboard"]}
        title="Painel Operacional"
        description="Visão consolidada de atendimento, comercial e financeiro da unidade."
        actions={
          <>
            <Select
              id="dashboard-periodo"
              value={period}
              onChange={(event) => setPeriod(event.target.value as PeriodFilter)}
              options={[
                { value: "today", label: "Hoje" },
                { value: "week", label: "Últimos 7 dias" },
                { value: "month", label: "Mês atual" }
              ]}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={handleExportDashboard}
              disabled={syncState !== "sincronizado"}
            >
              <Download size={15} /> Exportar
            </Button>
            <Button type="button" onClick={() => router.push("/agenda?novo=1")}>
              <Plus size={15} /> Novo agendamento
            </Button>
          </>
        }
      />

      {syncState !== "sincronizado" ? (
        <div className={styles.syncRow}>
          <Badge variant={syncState === "erro" ? "red" : "gray"}>{syncMessage}</Badge>
        </div>
      ) : null}

      <section className={styles.kpiGrid}>
        {kpis.map((kpi) => (
          <article key={kpi.id} className={`${styles.kpiTile} ${toneClass(kpi.tone)}`}>
            <p className={styles.kpiLabel}>{kpi.label}</p>
            <p className={styles.kpiValue}>{kpi.value}</p>
            <p className={styles.kpiDelta}>{kpi.delta}</p>
          </article>
        ))}
      </section>

      <section className={styles.contentGrid}>
        <Card>
          <CardHeader
            title="Atendimentos e faturamento"
            description="Comportamento diário por período selecionado."
          />
          <CardBody>
            <div className={styles.chartWrap}>
              <OperationalChart data={chartData} />
            </div>
          </CardBody>
        </Card>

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
                  <article key={appointment.id} className={styles.listItem}>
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
                  </article>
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
            description="Clientes cadastrados recentemente."
          />
          <CardBody>
            <div className={styles.listStack}>
              {recentRegistrations.length === 0 ? (
                <article className={styles.listItem}>
                  <div className={styles.lineSecondary}>
                    Nenhum cadastro recente encontrado.
                  </div>
                </article>
              ) : (
                recentRegistrations.map((registration) => (
                  <article key={registration.id} className={styles.listItem}>
                    <div className={styles.linePrimary}>
                      <strong>{registration.name}</strong>
                      <span>{registration.createdAt}</span>
                    </div>
                    <div className={styles.lineSecondary}>Pet: {registration.pet}</div>
                  </article>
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
