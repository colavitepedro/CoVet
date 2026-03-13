import { DashboardPanel } from "./dashboard-panel";
import { createProfessionalNameMap, formatProfessionalName, listClinicProfessionals } from "@/lib/professionals";
import { getAppPageContext } from "@/lib/app-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type PeriodFilter = "today" | "week" | "month" | "custom";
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
  syncState: "sincronizado" | "erro";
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

interface ClinicExportRow {
  name: string | null;
  legal_name: string | null;
  tax_id: string | null;
  email: string | null;
  phone: string | null;
  whatsapp_phone: string | null;
  website: string | null;
  address_street: string | null;
  address_number: string | null;
  address_complement: string | null;
  address_district: string | null;
  address_city: string | null;
  address_state: string | null;
  address_zip: string | null;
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
}

interface DashboardPageProps {
  searchParams?: {
    period?: string;
    start?: string;
    end?: string;
  };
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
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(value);
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(date);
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

function toDateInputValue(value: Date) {
  return value.toISOString().slice(0, 10);
}

function parseDateInputValue(value: string | undefined) {
  if (!value) return null;
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function dateKey(value: string) {
  return value.slice(0, 10);
}

function buildDayBuckets(start: Date, end: Date) {
  const formatter = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" });
  const buckets: ChartPoint[] = [];
  const cursor = startOfDay(start);
  const finish = startOfDay(end);

  while (cursor <= finish) {
    const key = cursor.toISOString().slice(0, 10);
    buckets.push({ key, day: formatter.format(cursor), atendimentos: 0, faturamento: 0 });
    cursor.setDate(cursor.getDate() + 1);
  }

  return buckets;
}

function quoteStatusLabel(value: string) {
  if (value === "draft") return "Rascunho";
  if (value === "sent") return "Enviado";
  if (value === "approved") return "Aceito";
  if (value === "converted") return "Convertido";
  if (value === "rejected") return "Rejeitado";
  return "Outro";
}

function normalizeOptionalText(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized && normalized.length > 0 ? normalized : null;
}

function buildClinicAddress(clinic: {
  address_street: string | null;
  address_number: string | null;
  address_complement: string | null;
  address_district: string | null;
  address_city: string | null;
  address_state: string | null;
  address_zip: string | null;
}) {
  const parts = [
    clinic.address_street,
    clinic.address_number,
    clinic.address_complement,
    clinic.address_district,
    clinic.address_city,
    clinic.address_state,
    clinic.address_zip
  ]
    .map((value) => normalizeOptionalText(value))
    .filter((value): value is string => Boolean(value));

  return parts.length > 0 ? parts.join(", ") : "-";
}

function buildCustomerProfileHref(customerId: string) {
  return `/clientes/${encodeURIComponent(customerId)}`;
}

function buildAgendaDateHref(value: string) {
  return `/agenda?data=${encodeURIComponent(dateKey(value))}`;
}

function normalizePeriod(value: string | undefined): PeriodFilter {
  if (value === "week" || value === "month" || value === "custom") return value;
  return "today";
}

function buildActiveRange(period: PeriodFilter, customRange: { start?: string; end?: string }): ActiveRange {
  const now = new Date();
  const today = startOfDay(now);

  if (period === "today") {
    return {
      startIso: today.toISOString(),
      endIso: now.toISOString(),
      label: "Hoje",
      stamp: `Hoje, ${formatDate(now)}`,
      exportSlug: `hoje-${toDateInputValue(now)}`,
      startInput: toDateInputValue(now),
      endInput: toDateInputValue(now)
    };
  }

  if (period === "week") {
    const start = new Date(today);
    start.setDate(start.getDate() - 6);
    return {
      startIso: start.toISOString(),
      endIso: now.toISOString(),
      label: "Últimos 7 dias",
      stamp: `${formatDate(start)} até ${formatDate(now)}`,
      exportSlug: `ultimos-7-dias-${toDateInputValue(start)}-${toDateInputValue(now)}`,
      startInput: toDateInputValue(start),
      endInput: toDateInputValue(now)
    };
  }

  if (period === "month") {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    return {
      startIso: start.toISOString(),
      endIso: now.toISOString(),
      label: "Mês atual",
      stamp: `${formatDate(start)} até ${formatDate(now)}`,
      exportSlug: `mes-atual-${toDateInputValue(start)}-${toDateInputValue(now)}`,
      startInput: toDateInputValue(start),
      endInput: toDateInputValue(now)
    };
  }

  const parsedStart = parseDateInputValue(customRange.start) ?? new Date(now.getFullYear(), now.getMonth(), 1);
  const parsedEnd = parseDateInputValue(customRange.end) ?? now;
  const orderedStart = parsedStart <= parsedEnd ? parsedStart : parsedEnd;
  const orderedEnd = parsedEnd >= parsedStart ? parsedEnd : parsedStart;
  const start = startOfDay(orderedStart);
  const end = endOfDay(orderedEnd);

  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    label: "Período personalizado",
    stamp: `${formatDate(orderedStart)} até ${formatDate(orderedEnd)}`,
    exportSlug: `personalizado-${toDateInputValue(orderedStart)}-${toDateInputValue(orderedEnd)}`,
    startInput: toDateInputValue(orderedStart),
    endInput: toDateInputValue(orderedEnd)
  };
}

const appointmentTypeLabel: Record<string, string> = {
  consultation: "Consulta",
  vaccine: "Vacina",
  exam: "Exame",
  surgery: "Cirurgia",
  grooming: "Banho e tosa"
};

async function loadDashboardData(clinicId: string, activeRange: ActiveRange): Promise<DashboardData> {
  const supabase = createSupabaseServerClient();
  const now = new Date();
  const start = new Date(activeRange.startIso);
  const end = new Date(activeRange.endIso);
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
    professionals
  ] = await Promise.all([
    supabase.from("appointments").select("id, status, scheduled_start, appointment_type").eq("clinic_id", clinicId).gte("scheduled_start", activeRange.startIso).lte("scheduled_start", activeRange.endIso).limit(2500),
    supabase.from("appointments").select("id, customer_id, appointment_type, scheduled_start, professional_id, pets!appointments_pet_clinic_fk(name), customers(full_name)").eq("clinic_id", clinicId).gte("scheduled_start", nowIso).order("scheduled_start", { ascending: true }).limit(6),
    supabase.from("quotes").select("id, total, status, created_at").eq("clinic_id", clinicId).gte("created_at", activeRange.startIso).lte("created_at", activeRange.endIso).limit(2500),
    supabase.from("customers").select("id, full_name, created_at").eq("clinic_id", clinicId).gte("created_at", activeRange.startIso).lte("created_at", activeRange.endIso).limit(2500),
    supabase.from("customers").select("id, full_name, created_at").eq("clinic_id", clinicId).gte("created_at", activeRange.startIso).lte("created_at", activeRange.endIso).order("created_at", { ascending: false }).limit(5),
    supabase.from("vaccinations").select("id", { count: "exact", head: true }).eq("clinic_id", clinicId).eq("status", "overdue"),
    supabase.from("appointments").select("id", { count: "exact", head: true }).eq("clinic_id", clinicId).eq("status", "scheduled").gte("scheduled_start", todayStart).lt("scheduled_start", tomorrowIso),
    listClinicProfessionals(supabase, clinicId)
  ]);

  if (appointmentsPeriodResult.error || upcomingResult.error || quotesResult.error || customersPeriodResult.error || recentCustomersResult.error || overdueVaccinationsResult.error || todayPendingResult.error) {
    return { syncState: "erro", syncMessage: "Falha ao carregar os dados do painel.", activeRange, kpis: [], chartData: [], appointmentTypeData: [], quoteStatusData: [], quoteValueData: [], upcomingAppointments: [], recentRegistrations: [], pendingToday: 0, overdueVaccinations: 0, approvedQuotes: 0 };
  }

  const appointmentsPeriod = (appointmentsPeriodResult.data ?? []) as AppointmentPeriodRow[];
  const upcomingRows = (upcomingResult.data ?? []) as UpcomingAppointmentRow[];
  const quotes = (quotesResult.data ?? []) as QuoteRow[];
  const periodCustomers = (customersPeriodResult.data ?? []) as CustomerRow[];
  const recentCustomers = (recentCustomersResult.data ?? []) as CustomerRow[];
  const professionalNameMap = createProfessionalNameMap(professionals);

  const recentCustomerIds = recentCustomers.map((customer) => customer.id);
  let petsByCustomer = new Map<string, string>();

  if (recentCustomerIds.length > 0) {
    const { data: petsData, error: petsError } = await supabase.from("pets").select("customer_id, name").eq("clinic_id", clinicId).in("customer_id", recentCustomerIds).order("created_at", { ascending: false });
    if (!petsError) {
      const pets = (petsData ?? []) as PetRow[];
      petsByCustomer = pets.reduce((map, pet) => {
        if (!map.has(pet.customer_id)) map.set(pet.customer_id, pet.name);
        return map;
      }, new Map<string, string>());
    }
  }

  const approvedOrConvertedQuotes = quotes.filter((quote) => quote.status === "approved" || quote.status === "converted");
  const openQuotes = quotes.filter((quote) => quote.status === "draft" || quote.status === "sent");
  const totalRevenue = approvedOrConvertedQuotes.reduce((sum, quote) => sum + toNumber(quote.total), 0);
  const openQuotesTotal = openQuotes.reduce((sum, quote) => sum + toNumber(quote.total), 0);
  const inProgressCount = appointmentsPeriod.filter((appointment) => appointment.status === "in_progress").length;
  const approvedCount = quotes.filter((quote) => quote.status === "approved").length;

  const chartByDay = new Map<string, ChartPoint>();
  for (const bucket of buildDayBuckets(start, end)) {
    chartByDay.set(bucket.key, { ...bucket });
  }
  for (const appointment of appointmentsPeriod) {
    const point = chartByDay.get(dateKey(appointment.scheduled_start));
    if (point) point.atendimentos += 1;
  }
  for (const quote of approvedOrConvertedQuotes) {
    const point = chartByDay.get(dateKey(quote.created_at));
    if (point) point.faturamento += toNumber(quote.total);
  }

  const appointmentTypeOrder = ["consultation", "vaccine", "exam", "surgery", "grooming"];
  const appointmentTypeCounts = appointmentsPeriod.reduce((map, appointment) => {
    const type = appointment.appointment_type ?? "other";
    map.set(type, (map.get(type) ?? 0) + 1);
    return map;
  }, new Map<string, number>());
  const quoteStatusOrder = ["draft", "sent", "approved", "converted", "rejected"];
  const quoteStatusCounts = quotes.reduce((map, quote) => {
    map.set(quote.status, (map.get(quote.status) ?? 0) + 1);
    return map;
  }, new Map<string, number>());
  const quoteStatusTotals = quotes.reduce((map, quote) => {
    map.set(quote.status, (map.get(quote.status) ?? 0) + toNumber(quote.total));
    return map;
  }, new Map<string, number>());

  return {
    syncState: "sincronizado",
    syncMessage: "Painel atualizado.",
    activeRange,
    kpis: [
      { id: "atendimentos", label: "Atendimentos no período", value: String(appointmentsPeriod.length), delta: `${inProgressCount} em andamento`, tone: "blue" },
      { id: "faturamento", label: "Faturamento aceito", value: formatCurrency(totalRevenue), delta: `${approvedOrConvertedQuotes.length} orçamentos convertidos ou aceitos`, tone: "green" },
      { id: "novos-clientes", label: "Novos clientes", value: String(periodCustomers.length), delta: "Cadastros no período selecionado", tone: "orange" },
      { id: "orcamentos-abertos", label: "Orçamentos em aberto", value: String(openQuotes.length), delta: `Total em aberto: ${formatCurrency(openQuotesTotal)}`, tone: "red" }
    ],
    chartData: Array.from(chartByDay.values()),
    appointmentTypeData: appointmentTypeOrder.map((type) => ({ label: appointmentTypeLabel[type] ?? "Atendimento", value: appointmentTypeCounts.get(type) ?? 0 })),
    quoteStatusData: quoteStatusOrder.map((status) => ({ label: quoteStatusLabel(status), value: quoteStatusCounts.get(status) ?? 0 })),
    quoteValueData: quoteStatusOrder.map((status) => ({ label: quoteStatusLabel(status), value: quoteStatusTotals.get(status) ?? 0 })),
    upcomingAppointments: upcomingRows.map((row) => {
      const pet = firstRelationItem(row.pets);
      const customer = firstRelationItem(row.customers);
      return {
        id: row.id,
        petName: pet?.name ?? "Pet não identificado",
        tutorName: customer?.full_name ?? "Tutor não identificado",
        time: formatHour(row.scheduled_start),
        type: appointmentTypeLabel[row.appointment_type] ?? "Atendimento",
        professional: formatProfessionalName(row.professional_id, professionalNameMap),
        href: row.customer_id ? buildCustomerProfileHref(row.customer_id) : buildAgendaDateHref(row.scheduled_start)
      };
    }),
    recentRegistrations: recentCustomers.map((customer) => ({
      id: customer.id,
      name: customer.full_name,
      pet: petsByCustomer.get(customer.id) ?? "Sem pet vinculado",
      createdAt: formatDateTime(customer.created_at),
      href: buildCustomerProfileHref(customer.id)
    })),
    pendingToday: todayPendingResult.count ?? 0,
    overdueVaccinations: overdueVaccinationsResult.count ?? 0,
    approvedQuotes: approvedCount
  };
}

async function loadDashboardExportProfile(
  clinicId: string,
  fallbackClinicName: string,
  generatedBy: string
): Promise<DashboardExportProfile> {
  const supabase = createSupabaseServerClient();
  const { data } = await supabase
    .from("clinics")
    .select(
      [
        "name",
        "legal_name",
        "tax_id",
        "email",
        "phone",
        "whatsapp_phone",
        "website",
        "address_street",
        "address_number",
        "address_complement",
        "address_district",
        "address_city",
        "address_state",
        "address_zip"
      ].join(", ")
    )
    .eq("id", clinicId)
    .maybeSingle();
  const clinic = (data ?? null) as ClinicExportRow | null;

  return {
    clinicName: normalizeOptionalText(clinic?.name) ?? fallbackClinicName,
    clinicLegalName: normalizeOptionalText(clinic?.legal_name) ?? "-",
    clinicTaxId: normalizeOptionalText(clinic?.tax_id) ?? "-",
    clinicEmail: normalizeOptionalText(clinic?.email) ?? "-",
    clinicPhone: normalizeOptionalText(clinic?.phone) ?? "-",
    clinicWhatsappPhone: normalizeOptionalText(clinic?.whatsapp_phone) ?? "-",
    clinicWebsite: normalizeOptionalText(clinic?.website) ?? "-",
    clinicAddress: clinic ? buildClinicAddress(clinic) : "-",
    generatedBy: normalizeOptionalText(generatedBy) ?? "Equipe CoVet"
  };
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const context = await getAppPageContext();
  const period = normalizePeriod(searchParams?.period);
  const activeRange = buildActiveRange(period, { start: searchParams?.start, end: searchParams?.end });
  const [initialData, exportProfile] = await Promise.all([
    loadDashboardData(context.activeMembership.clinicId, activeRange),
    loadDashboardExportProfile(
      context.activeMembership.clinicId,
      context.activeMembership.clinicName,
      context.userDisplayName
    )
  ]);

  return (
    <DashboardPanel
      initialData={initialData}
      initialPeriod={period}
      exportProfile={exportProfile}
    />
  );
}
