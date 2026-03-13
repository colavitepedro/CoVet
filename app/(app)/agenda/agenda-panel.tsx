"use client";

import {
  CalendarClock,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  CircleX,
  Download,
  ExternalLink,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Scissors,
  Trash2
} from "lucide-react";
import { FormEvent, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import {
  AutocompleteSelect,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  Drawer,
  Input,
  MobilePageActions,
  Modal,
  Select,
  Tabs,
  Textarea
} from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  supportedGroomingCatalogKinds,
  type GroomingCatalogKind
} from "@/lib/catalog";
import {
  formatPackageBalanceSummary,
  formatPackageItemBalanceLabel,
  groupCustomerPackageBalances,
  packageDisplayName,
  type CustomerPackageBalanceRow,
  type GroupedCustomerPackageBalance
} from "@/lib/package-balances";
import {
  formatPackageConsumptionFeedback,
  formatPackageUsageSummary,
  normalizePackageUsageItems,
  type PackageUsageItem
} from "@/lib/package-usage";
import {
  searchCatalogItemOptions,
  searchCustomerOptions,
  searchPetOptions,
  searchProfessionalOptions
} from "@/lib/fk-autocomplete";
import {
  createProfessionalNameMap,
  formatProfessionalName,
  listClinicProfessionals,
  type ClinicProfessional
} from "@/lib/professionals";
import {
  buildGroomingMeta,
  buildStructuredGroomingPayload,
  groomingModeLabel,
  groomingServiceKindLabel,
  parseGroomingRecord,
  serializeGroomingNotes,
  type GroomingAppointmentFields,
  type GroomingServiceMeta,
  type GroomingServiceMode,
  type GroomingServiceSelection
} from "@/lib/grooming";
import { isMissingColumnError } from "@/lib/supabase-errors";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { useViewportMatch } from "@/lib/use-viewport-match";
import styles from "./agenda.module.css";

type AppointmentStatus = "scheduled" | "in_progress" | "completed" | "cancelled";
type AppointmentType = "consultation" | "vaccine" | "exam" | "surgery" | "grooming";
type AppointmentBillingMode = "none" | "service" | "package" | "grooming";
type AgendaModuleVariant = "agenda" | "grooming";
type ViewMode = "board" | "list" | "timeline";
type DateFilter = "today" | "tomorrow" | "week" | "month" | "specific" | "all";
type SupabaseRelation<T> = T | (T[] & Partial<T>) | null;
type CreateGroomingMode = GroomingServiceMode | "";

interface AppointmentRow extends GroomingAppointmentFields {
  id: string;
  customer_id: string;
  pet_id: string;
  professional_id: string | null;
  appointment_type: AppointmentType;
  scheduled_start: string;
  scheduled_end: string;
  status: AppointmentStatus;
  cancellation_reason: string | null;
  notes: string | null;
  billing_mode: AppointmentBillingMode;
  service_catalog_item_id: string | null;
  service_label: string | null;
  service_unit_price: number | string | null;
  customer_package_id: string | null;
  package_item_id: string | null;
  package_item_label: string | null;
  package_usage_quantity: number | string | null;
  package_usage_items:
    | Array<{
        packageItemId?: string | null;
        packageItemLabel?: string | null;
        quantity?: number | string | null;
      }>
    | null;
  financial_quote_id: string | null;
  follow_up_of_appointment_id: string | null;
  created_at: string;
  customers: SupabaseRelation<{ full_name: string }>;
  pets: SupabaseRelation<{ name: string }>;
}

interface AgendaPanelProps {
  clinicId: string;
  clinicName: string;
  currentUserId: string;
  canWriteAgenda: boolean;
  canWriteQuotes?: boolean;
  canReadCustomers: boolean;
  canReadPets: boolean;
  moduleVariant?: AgendaModuleVariant;
  initialDate?: string | null;
  openCreateOnLoad?: boolean;
  initialStart?: string | null;
  initialEnd?: string | null;
  initialCustomerId?: string | null;
  initialCustomerLabel?: string | null;
  initialPetId?: string | null;
  initialPetLabel?: string | null;
  initialAppointmentType?: AppointmentType | null;
  initialFollowUpOfAppointmentId?: string | null;
}

interface AppointmentViewModel extends AppointmentRow {
  startDate: Date;
  endDate: Date;
  dateKey: string;
  petName: string;
  customerName: string;
  queueName: string;
  professionalName: string;
  typeName: string;
  displayNotes: string | null;
  groomingMeta: GroomingServiceMeta | null;
  billingSummary: string | null;
  searchIndex: string;
}

interface GroomingCatalogItem {
  id: string;
  name: string;
  sale_price: number | string | null;
  grooming_service_kind: GroomingCatalogKind | null;
}

interface PackageUsageSelection {
  id: string;
  packageItemId: string;
  quantity: string;
}

const APPOINTMENT_SELECT_BASE_LEGACY =
  "id, customer_id, pet_id, professional_id, appointment_type, scheduled_start, scheduled_end, status, cancellation_reason, notes, billing_mode, service_catalog_item_id, service_label, service_unit_price, customer_package_id, package_item_id, package_item_label, package_usage_quantity, financial_quote_id, follow_up_of_appointment_id, created_at, customers(full_name), pets!appointments_pet_clinic_fk(name)";
const APPOINTMENT_SELECT_BASE = `${APPOINTMENT_SELECT_BASE_LEGACY}, package_usage_items`;
const APPOINTMENT_SELECT_WITH_GROOMING_LEGACY_WORKFLOW = `${APPOINTMENT_SELECT_BASE_LEGACY}, grooming_service_mode, grooming_bath_catalog_item_id, grooming_bath_label, grooming_bath_price, grooming_trim_catalog_item_id, grooming_trim_label, grooming_trim_price`;
const APPOINTMENT_SELECT_WITH_GROOMING = `${APPOINTMENT_SELECT_BASE}, grooming_service_mode, grooming_bath_catalog_item_id, grooming_bath_label, grooming_bath_price, grooming_trim_catalog_item_id, grooming_trim_label, grooming_trim_price`;
const GROOMING_STRUCTURED_COLUMNS = [
  "grooming_service_mode",
  "grooming_bath_catalog_item_id",
  "grooming_bath_label",
  "grooming_bath_price",
  "grooming_trim_catalog_item_id",
  "grooming_trim_label",
  "grooming_trim_price"
];
const APPOINTMENT_WORKFLOW_COLUMNS = [
  "billing_mode",
  "service_catalog_item_id",
  "service_label",
  "service_unit_price",
  "customer_package_id",
  "package_item_id",
  "package_item_label",
  "package_usage_quantity",
  "package_usage_items",
  "financial_quote_id",
  "follow_up_of_appointment_id"
];
const GROOMING_MODE_OPTIONS: Array<{
  value: GroomingServiceMode;
  label: string;
  description: string;
}> = [
  {
    value: "bath",
    label: "Banho",
    description: "Ative apenas o banho para selecionar o serviço e o preço desse item."
  },
  {
    value: "trim",
    label: "Tosa",
    description: "Ative apenas a tosa para trabalhar só com esse serviço."
  },
  {
    value: "bath_trim",
    label: "Banho e Tosa",
    description: "Use os dois quando o atendimento combinar banho e tosa no mesmo agendamento."
  }
];

interface AgendaModuleConfig {
  variant: AgendaModuleVariant;
  breadcrumbs: string[];
  title: string;
  description: (clinicName: string) => string;
  createButtonLabel: string;
  createModalTitle: string;
  createSubmitLabel: string;
  rescheduleTitle: string;
  rescheduleSubmitLabel: string;
  cancelTitle: string;
  recordCountLabel: string;
  emptyListMessage: string;
  emptyColumnMessage: string;
  emptyTimelineMessage: string;
  emptyExportMessage: string;
  searchPlaceholder: string;
  loadingListMessage: string;
  exportPrefix: string;
  exportTitle: (clinicName: string) => string;
  calendarName: (clinicName: string) => string;
  loadErrorMessage: string;
  pdfErrorMessage: string;
  updateErrorMessage: string;
  createPermissionMessage: string;
  createSelectionMessage: string;
  createErrorMessage: string;
  createSuccessMessage: string;
  rescheduleErrorMessage: string;
  rescheduleSuccessMessage: string;
  listTotalLabel: (count: number) => string;
  actionLabels: {
    start: string;
    complete: string;
  };
  fixedTypeHint?: string;
  kpiLabels: {
    scheduled: string;
    inProgress: string;
    completed: string;
    cancelled: string;
  };
  fixedType?: AppointmentType;
  hideQueueFilter?: boolean;
  hideTypeFilter?: boolean;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function typeLabel(type: AppointmentType) {
  if (type === "consultation") return "Consulta";
  if (type === "vaccine") return "Vacina";
  if (type === "exam") return "Exame";
  if (type === "surgery") return "Cirurgia";
  return "Banho e Tosa";
}

function getAgendaModuleConfig(variant: AgendaModuleVariant): AgendaModuleConfig {
  if (variant === "grooming") {
    return {
      variant,
      breadcrumbs: ["CoVet", "Operação", "Banho e Tosa"],
      title: "Banho e Tosa",
      description: (clinicName) => `Gestão operacional dos serviços de banho e tosa da ${clinicName}.`,
      createButtonLabel: "Novo banho e tosa",
      createModalTitle: "Novo banho e tosa",
      createSubmitLabel: "Salvar serviço",
      rescheduleTitle: "Remarcar banho e tosa",
      rescheduleSubmitLabel: "Salvar remarcação",
      cancelTitle: "Cancelar banho e tosa",
      recordCountLabel: "serviço(s)",
      emptyListMessage: "Nenhum serviço de banho e tosa encontrado.",
      emptyColumnMessage: "Sem serviços.",
      emptyTimelineMessage: "Nenhum serviço no período.",
      emptyExportMessage: "Nenhum serviço de banho e tosa disponível para exportação.",
      searchPlaceholder: "Tutor, pet, serviço...",
      loadingListMessage: "Carregando serviços de banho e tosa...",
      exportPrefix: "banho-e-tosa",
      exportTitle: (clinicName) => `Agenda de banho e tosa - ${clinicName}`,
      calendarName: (clinicName) => `Banho e Tosa CoVet - ${clinicName}`,
      loadErrorMessage: "Não foi possível carregar os serviços de banho e tosa.",
      pdfErrorMessage: "Não foi possível gerar o PDF do banho e tosa.",
      updateErrorMessage: "Não foi possível atualizar o serviço de banho e tosa.",
      createPermissionMessage: "Sem permissão para criar serviço de banho e tosa.",
      createSelectionMessage: "Selecione tutor e pet para registrar o serviço.",
      createErrorMessage: "Não foi possível criar o serviço de banho e tosa.",
      createSuccessMessage: "Serviço de banho e tosa criado com sucesso.",
      rescheduleErrorMessage: "Não foi possível remarcar o serviço de banho e tosa.",
      rescheduleSuccessMessage: "Serviço de banho e tosa remarcado com sucesso.",
      listTotalLabel: (count) => `${count} serviço(s) listado(s)`,
      actionLabels: {
        start: "Iniciar",
        complete: "Finalizar"
      },
      fixedTypeHint: "Tipo fixo: Banho e Tosa.",
      kpiLabels: {
        scheduled: "Agendados",
        inProgress: "Em execução",
        completed: "Finalizados",
        cancelled: "Cancelados"
      },
      fixedType: "grooming",
      hideQueueFilter: true,
      hideTypeFilter: true
    };
  }

  return {
    variant,
    breadcrumbs: ["CoVet", "Operação", "Agenda"],
    title: "Agenda Operacional",
    description: (clinicName) => `Rotina completa de agendamentos da ${clinicName}.`,
    createButtonLabel: "Novo agendamento",
    createModalTitle: "Novo agendamento",
    createSubmitLabel: "Salvar agendamento",
    rescheduleTitle: "Remarcar agendamento",
    rescheduleSubmitLabel: "Salvar remarcação",
    cancelTitle: "Cancelar agendamento",
    recordCountLabel: "agendamento(s)",
    emptyListMessage: "Nenhum agendamento encontrado.",
    emptyColumnMessage: "Sem agendamentos.",
    emptyTimelineMessage: "Nenhum evento no período.",
    emptyExportMessage: "Nenhum agendamento disponível para exportação.",
    searchPlaceholder: "Tutor, pet, tipo...",
    loadingListMessage: "Carregando agenda...",
    exportPrefix: "agenda",
    exportTitle: (clinicName) => `Agenda operacional - ${clinicName}`,
    calendarName: (clinicName) => `Agenda CoVet - ${clinicName}`,
    loadErrorMessage: "Não foi possível carregar a agenda.",
    pdfErrorMessage: "Não foi possível gerar o PDF da agenda.",
    updateErrorMessage: "Não foi possível atualizar o agendamento.",
    createPermissionMessage: "Sem permissão para criar agendamento.",
    createSelectionMessage: "Selecione tutor e pet para agendar.",
    createErrorMessage: "Não foi possível criar o agendamento.",
    createSuccessMessage: "Agendamento criado com sucesso.",
    rescheduleErrorMessage: "Não foi possível remarcar o agendamento.",
    rescheduleSuccessMessage: "Agendamento remarcado com sucesso.",
    listTotalLabel: (count) => `${count} agendamento(s) listado(s)`,
    actionLabels: {
      start: "Iniciar",
      complete: "Concluir"
    },
    kpiLabels: {
      scheduled: "Agendados",
      inProgress: "Em atendimento",
      completed: "Concluídos",
      cancelled: "Cancelados"
    }
  };
}

function queueLabel(type: AppointmentType) {
  if (type === "consultation") return "Consultório";
  if (type === "vaccine") return "Sala vacinas";
  if (type === "exam") return "Sala exames";
  if (type === "surgery") return "Centro cirúrgico";
  return "Banho e Tosa";
}

function billingModeLabel(mode: AppointmentBillingMode) {
  if (mode === "service") return "Serviço avulso";
  if (mode === "package") return "Consumo de pacote";
  if (mode === "grooming") return "Banho e tosa";
  return "Sem cobrança automática";
}

function appointmentRouteForType(type: AppointmentType) {
  return type === "grooming" ? "/banho-e-tosa" : "/agenda";
}

function statusLabel(status: AppointmentStatus, moduleVariant: AgendaModuleVariant = "agenda") {
  if (status === "scheduled") return "Agendado";
  if (status === "in_progress") {
    return moduleVariant === "grooming" ? "Em execução" : "Em atendimento";
  }
  if (status === "completed") {
    return moduleVariant === "grooming" ? "Finalizado" : "Concluído";
  }
  return "Cancelado";
}

function statusVariant(status: AppointmentStatus): "blue" | "orange" | "green" | "red" {
  if (status === "scheduled") return "blue";
  if (status === "in_progress") return "orange";
  if (status === "completed") return "green";
  return "red";
}

function parseDate(value: string | null) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function toDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function toDateLabel(date: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit"
  }).format(date);
}

function toLongDateLabel(date: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric"
  }).format(date);
}

function fromDateKey(value: string | null | undefined) {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

function normalizeDateInput(value: string | null | undefined) {
  const parsed = fromDateKey(value);
  return parsed ? toDateKey(parsed) : null;
}

function toDateTimeLabel(value: string | null) {
  const date = parseDate(value);
  if (!date) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(date);
}

function toTimeLabel(value: string | null) {
  const date = parseDate(value);
  if (!date) return "--:--";
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}

function toLocalDateTimeInput(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  const hour = String(value.getHours()).padStart(2, "0");
  const minute = String(value.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

function normalizeDateTimeInput(value: string | null | undefined) {
  if (!value) return null;
  const parsed = parseDate(value);
  if (!parsed) return null;
  return toLocalDateTimeInput(parsed);
}

function buildCreateWindow(
  dateKey: string | null | undefined,
  startValue?: string | null,
  endValue?: string | null
) {
  const normalizedStart = normalizeDateTimeInput(startValue);
  const normalizedEnd = normalizeDateTimeInput(endValue);

  if (normalizedStart) {
    const startDate = parseDate(normalizedStart);
    let endDate = normalizedEnd ? parseDate(normalizedEnd) : null;
    if (!startDate) {
      return {
        start: roundNow(0),
        end: roundNow(30)
      };
    }
    if (!endDate || endDate <= startDate) {
      endDate = new Date(startDate.getTime() + 30 * 60 * 1000);
    }
    return {
      start: normalizedStart,
      end: toLocalDateTimeInput(endDate)
    };
  }

  const baseDate = fromDateKey(dateKey) ?? new Date();
  const now = new Date();
  const startDate = new Date(baseDate);
  startDate.setHours(9, 0, 0, 0);

  if (toDateKey(baseDate) === toDateKey(now)) {
    const roundedNow = new Date(now);
    roundedNow.setMinutes(Math.ceil(now.getMinutes() / 30) * 30, 0, 0);
    if (roundedNow.getTime() > startDate.getTime()) {
      startDate.setTime(roundedNow.getTime());
    }
  }

  const endDate = normalizedEnd ? parseDate(normalizedEnd) : null;

  return {
    start: toLocalDateTimeInput(startDate),
    end: toLocalDateTimeInput(
      endDate && endDate > startDate ? endDate : new Date(startDate.getTime() + 30 * 60 * 1000)
    )
  };
}

function roundNow(minutesOffset: number) {
  const date = new Date();
  const rounded = new Date(date);
  rounded.setMinutes(Math.ceil(date.getMinutes() / 30) * 30 + minutesOffset, 0, 0);
  return toLocalDateTimeInput(rounded);
}

function startOfDay(baseDate: Date) {
  const date = new Date(baseDate);
  date.setHours(0, 0, 0, 0);
  return date;
}

function addDays(baseDate: Date, days: number) {
  const date = new Date(baseDate);
  date.setDate(date.getDate() + days);
  return date;
}

function shortProfessional(value: string | null) {
  if (!value) return "Não atribuído";
  return "Profissional da clínica";
}

function downloadTextFile(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function sanitizeFileSegment(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

function mapDbError(message: string | undefined, fallback: string) {
  const text = (message ?? "").toLowerCase();
  if (text.includes("appointments_professional_no_overlap")) {
    return "Conflito: profissional já possui compromisso neste horário.";
  }
  if (text.includes("appointments_pet_no_overlap")) {
    return "Conflito: pet já possui compromisso neste horário.";
  }
  if (text.includes("scheduled_end")) {
    return "Horário final deve ser maior que o horário inicial.";
  }
  if (text.includes("cancellation_reason")) {
    return "Informe o motivo do cancelamento.";
  }
  return fallback;
}

function parseNonNegativeCurrency(value: string) {
  const normalized = value.replace(",", ".").trim();
  if (!normalized) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return Math.round(parsed * 100) / 100;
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

function createPackageUsageSelection(id: number): PackageUsageSelection {
  return {
    id: `package-usage-${id}`,
    packageItemId: "",
    quantity: "1"
  };
}

function groomingSummaryLines(meta: GroomingServiceMeta | null) {
  if (!meta || meta.selections.length === 0) {
    return [];
  }

  return [
    `Composição: ${groomingModeLabel(meta.mode)}`,
    ...meta.selections.map(
      (selection) =>
        `${groomingServiceKindLabel(selection.kind)}: ${selection.label} (${formatCurrency(selection.unitPrice)})`
    ),
    `Total previsto: ${formatCurrency(meta.total)}`
  ];
}

export function AgendaPanel({
  clinicId,
  clinicName,
  currentUserId,
  canWriteAgenda,
  canWriteQuotes = false,
  canReadCustomers,
  canReadPets,
  moduleVariant = "agenda",
  initialDate,
  openCreateOnLoad = false,
  initialStart,
  initialEnd,
  initialCustomerId,
  initialCustomerLabel,
  initialPetId,
  initialPetLabel,
  initialAppointmentType,
  initialFollowUpOfAppointmentId
}: AgendaPanelProps) {
  const moduleConfig = useMemo(() => getAgendaModuleConfig(moduleVariant), [moduleVariant]);
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const initialSelectedDate = useMemo(
    () => normalizeDateInput(initialDate) ?? toDateKey(new Date()),
    [initialDate]
  );
  const initialCreateWindow = useMemo(
    () => buildCreateWindow(initialSelectedDate, initialStart, initialEnd),
    [initialEnd, initialSelectedDate, initialStart]
  );
  const cacheRef = useRef<AppointmentRow[] | null>(null);
  const professionalCacheRef = useRef<ClinicProfessional[] | null>(null);
  const groomingServiceCacheRef = useRef<Map<string, GroomingCatalogItem>>(new Map());
  const requestIdRef = useRef(0);
  const autoCreateSignatureRef = useRef<string | null>(null);
  const packageUsageIdRef = useRef(0);
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [professionals, setProfessionals] = useState<ClinicProfessional[]>([]);
  const [packageBalances, setPackageBalances] = useState<CustomerPackageBalanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingPackageBalances, setLoadingPackageBalances] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [creatingQuoteId, setCreatingQuoteId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const defaultDateFilter = initialDate ? "specific" : "all";
  const [viewMode, setViewMode] = useState<ViewMode>("board");
  const [appointmentsCollapsed, setAppointmentsCollapsed] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>(defaultDateFilter);
  const [selectedDate, setSelectedDate] = useState(initialSelectedDate);
  const [queueFilter, setQueueFilter] = useState("all");
  const [professionalFilter, setProfessionalFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState(moduleConfig.fixedType ?? "all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const isMobile = useViewportMatch(760);
  const [createOpen, setCreateOpen] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [customerLabel, setCustomerLabel] = useState("");
  const [petId, setPetId] = useState("");
  const [petLabel, setPetLabel] = useState("");
  const [appointmentType, setAppointmentType] = useState<AppointmentType>(
    moduleConfig.fixedType ?? initialAppointmentType ?? "consultation"
  );
  const [billingMode, setBillingMode] = useState<AppointmentBillingMode>(
    moduleVariant === "grooming" ? "grooming" : "none"
  );
  const [serviceCatalogItemId, setServiceCatalogItemId] = useState("");
  const [serviceCatalogItemLabel, setServiceCatalogItemLabel] = useState("");
  const [serviceUnitPrice, setServiceUnitPrice] = useState("");
  const [selectedCustomerPackageId, setSelectedCustomerPackageId] = useState("");
  const [packageUsageSelections, setPackageUsageSelections] = useState<PackageUsageSelection[]>([
    { id: "package-usage-0", packageItemId: "", quantity: "1" }
  ]);
  const [professionalId, setProfessionalId] = useState("");
  const [professionalLabel, setProfessionalLabel] = useState("");
  const [scheduledStart, setScheduledStart] = useState(initialCreateWindow.start);
  const [scheduledEnd, setScheduledEnd] = useState(initialCreateWindow.end);
  const [groomingMode, setGroomingMode] = useState<CreateGroomingMode>("");
  const [bathServiceId, setBathServiceId] = useState("");
  const [bathServiceLabel, setBathServiceLabel] = useState("");
  const [bathServicePrice, setBathServicePrice] = useState("");
  const [trimServiceId, setTrimServiceId] = useState("");
  const [trimServiceLabel, setTrimServiceLabel] = useState("");
  const [trimServicePrice, setTrimServicePrice] = useState("");
  const [notes, setNotes] = useState("");
  const [followUpOfAppointmentId, setFollowUpOfAppointmentId] = useState(
    initialFollowUpOfAppointmentId ?? ""
  );
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleStart, setRescheduleStart] = useState("");
  const [rescheduleEnd, setRescheduleEnd] = useState("");
  const [rescheduleProfessional, setRescheduleProfessional] = useState("");
  const [rescheduleProfessionalLabel, setRescheduleProfessionalLabel] = useState("");
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(searchTerm);
  const effectiveTypeFilter = moduleConfig.fixedType ?? typeFilter;
  const createEmptyPackageUsageSelection = useCallback(() => {
    packageUsageIdRef.current += 1;
    return createPackageUsageSelection(packageUsageIdRef.current);
  }, []);

  const loadData = useCallback(
    async (showRefresh: boolean) => {
      if (!supabase) return;
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;

      if (!showRefresh && cacheRef.current && professionalCacheRef.current) {
        setAppointments(cacheRef.current);
        setProfessionals(professionalCacheRef.current);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (showRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMessage(null);

      const professionalsPromise = listClinicProfessionals(supabase, clinicId);

      const runAppointmentsQuery = (selectClause: string) => {
        let query = supabase
          .from("appointments")
          .select(selectClause)
          .eq("clinic_id", clinicId)
          .order("scheduled_start", { ascending: true })
          .limit(1200);

        if (moduleConfig.fixedType) {
          query = query.eq("appointment_type", moduleConfig.fixedType);
        }

        return query;
      };

      const selectFallbacks = [
        APPOINTMENT_SELECT_WITH_GROOMING,
        APPOINTMENT_SELECT_WITH_GROOMING_LEGACY_WORKFLOW,
        APPOINTMENT_SELECT_BASE,
        APPOINTMENT_SELECT_BASE_LEGACY
      ];

      let appointmentsResult = await runAppointmentsQuery(selectFallbacks[0]);
      for (const selectClause of selectFallbacks.slice(1)) {
        if (!isMissingColumnError(appointmentsResult.error)) {
          break;
        }
        appointmentsResult = await runAppointmentsQuery(selectClause);
      }

      if (requestId !== requestIdRef.current) {
        return;
      }

      if (appointmentsResult.error) {
        setErrorMessage(moduleConfig.loadErrorMessage);
      }

      const nextAppointments = (appointmentsResult.data ?? []) as AppointmentRow[];
      const nextProfessionals = await professionalsPromise;
      cacheRef.current = nextAppointments;
      professionalCacheRef.current = nextProfessionals;
      setAppointments(nextAppointments);
      setProfessionals(nextProfessionals);
      setLoading(false);
      setRefreshing(false);
    },
    [clinicId, moduleConfig.fixedType, moduleConfig.loadErrorMessage, supabase]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (isMobile) {
      setViewMode("list");
      return;
    }

    setFiltersOpen(false);
  }, [isMobile]);

  useEffect(() => {
    cacheRef.current = null;
    professionalCacheRef.current = null;
    groomingServiceCacheRef.current.clear();
  }, [clinicId]);

  useEffect(() => {
    const nextDate = normalizeDateInput(initialDate);
    if (!nextDate) return;
    setSelectedDate(nextDate);
    setDateFilter("specific");
  }, [initialDate]);

  useEffect(() => {
    if (!moduleConfig.fixedType) return;
    setTypeFilter(moduleConfig.fixedType);
    setAppointmentType(moduleConfig.fixedType);
  }, [moduleConfig.fixedType]);

  useEffect(() => {
    if (moduleVariant === "grooming" || appointmentType === "grooming") {
      setBillingMode((current) => (current === "package" ? "package" : "grooming"));
      return;
    }

    setBillingMode((current) => (current === "grooming" ? "none" : current));
  }, [appointmentType, moduleVariant]);

  const loadCustomerOptions = useCallback(
    async (term: string) => {
      if (!supabase || !canReadCustomers) return [];
      return searchCustomerOptions(supabase, clinicId, term);
    },
    [canReadCustomers, clinicId, supabase]
  );

  const loadPetOptions = useCallback(
    async (term: string) => {
      if (!supabase || !canReadPets || !customerId) return [];
      return searchPetOptions(supabase, clinicId, term, { customerId });
    },
    [canReadPets, clinicId, customerId, supabase]
  );

  const loadPackageBalances = useCallback(
    async (nextCustomerId: string, nextPetId: string) => {
      if (!supabase || !nextCustomerId) {
        setPackageBalances([]);
        return;
      }

      setLoadingPackageBalances(true);
      const { data, error } = await supabase.rpc("list_customer_package_balances", {
        p_clinic_id: clinicId,
        p_customer_id: nextCustomerId,
        p_pet_id: nextPetId || null
      });
      setLoadingPackageBalances(false);

      if (error) {
        setPackageBalances([]);
        return;
      }

      setPackageBalances((data ?? []) as CustomerPackageBalanceRow[]);
    },
    [clinicId, supabase]
  );

  const loadServiceOptions = useCallback(
    async (term: string) => {
      if (!supabase || moduleVariant === "grooming") return [];
      return searchCatalogItemOptions(supabase, clinicId, term, {
        kind: "service"
      });
    },
    [clinicId, moduleVariant, supabase]
  );

  const loadProfessionalOptions = useCallback(
    async (term: string) => {
      if (!supabase || !canWriteAgenda) return [];
      return searchProfessionalOptions(supabase, clinicId, term);
    },
    [canWriteAgenda, clinicId, supabase]
  );

  const loadBathServiceOptions = useCallback(
    async (term: string) => {
      if (!supabase || moduleVariant !== "grooming") return [];
      return searchCatalogItemOptions(supabase, clinicId, term, {
        kind: "grooming",
        groomingKinds: [...supportedGroomingCatalogKinds("bath")]
      });
    },
    [clinicId, moduleVariant, supabase]
  );

  const loadTrimServiceOptions = useCallback(
    async (term: string) => {
      if (!supabase || moduleVariant !== "grooming") return [];
      return searchCatalogItemOptions(supabase, clinicId, term, {
        kind: "grooming",
        groomingKinds: [...supportedGroomingCatalogKinds("trim")]
      });
    },
    [clinicId, moduleVariant, supabase]
  );

  const loadGroomingServiceItem = useCallback(
    async (serviceId: string) => {
      const normalizedServiceId = serviceId.trim();
      if (!supabase || !normalizedServiceId) return null;

      const cached = groomingServiceCacheRef.current.get(normalizedServiceId);
      if (cached) {
        return cached;
      }

      const { data, error } = await supabase
        .from("catalog_items")
        .select("id, name, sale_price, grooming_service_kind")
        .eq("clinic_id", clinicId)
        .eq("kind", "grooming")
        .eq("id", normalizedServiceId)
        .maybeSingle();

      if (error || !data) {
        return null;
      }

      const item = data as GroomingCatalogItem;
      groomingServiceCacheRef.current.set(normalizedServiceId, item);
      return item;
    },
    [clinicId, supabase]
  );

  useEffect(() => {
    async function hydrateBathService() {
      if (!bathServiceId) return;
      const item = await loadGroomingServiceItem(bathServiceId);
      if (!item) return;
      if (!bathServiceLabel) {
        setBathServiceLabel(item.name);
      }
      if (!bathServicePrice.trim()) {
        setBathServicePrice(toNumber(item.sale_price).toFixed(2));
      }
    }

    void hydrateBathService();
  }, [bathServiceId, bathServiceLabel, bathServicePrice, loadGroomingServiceItem]);

  useEffect(() => {
    async function hydrateTrimService() {
      if (!trimServiceId) return;
      const item = await loadGroomingServiceItem(trimServiceId);
      if (!item) return;
      if (!trimServiceLabel) {
        setTrimServiceLabel(item.name);
      }
      if (!trimServicePrice.trim()) {
        setTrimServicePrice(toNumber(item.sale_price).toFixed(2));
      }
    }

    void hydrateTrimService();
  }, [loadGroomingServiceItem, trimServiceId, trimServiceLabel, trimServicePrice]);

  useEffect(() => {
    async function hydrateServiceItem() {
      if (!serviceCatalogItemId || !supabase || moduleVariant === "grooming") return;
      const { data, error } = await supabase
        .from("catalog_items")
        .select("id, name, sale_price")
        .eq("clinic_id", clinicId)
        .eq("kind", "service")
        .eq("id", serviceCatalogItemId)
        .maybeSingle();

      if (error || !data) {
        return;
      }

      if (!serviceCatalogItemLabel) {
        setServiceCatalogItemLabel(data.name ?? "");
      }

      if (!serviceUnitPrice.trim()) {
        setServiceUnitPrice(toNumber((data as { sale_price: number | string | null }).sale_price).toFixed(2));
      }
    }

    void hydrateServiceItem();
  }, [clinicId, moduleVariant, serviceCatalogItemId, serviceCatalogItemLabel, serviceUnitPrice, supabase]);

  useEffect(() => {
    if (!customerId) {
      setPackageBalances([]);
      setSelectedCustomerPackageId("");
      setPackageUsageSelections([{ id: "package-usage-0", packageItemId: "", quantity: "1" }]);
      return;
    }

    void loadPackageBalances(customerId, petId);
  }, [customerId, loadPackageBalances, petId]);

  const needsBathService =
    moduleVariant === "grooming" && (groomingMode === "bath" || groomingMode === "bath_trim");
  const needsTrimService =
    moduleVariant === "grooming" && (groomingMode === "trim" || groomingMode === "bath_trim");

  const groomingSelections = useMemo(() => {
    const selections: GroomingServiceSelection[] = [];
    const bathPriceValue = parseNonNegativeCurrency(bathServicePrice);
    const trimPriceValue = parseNonNegativeCurrency(trimServicePrice);

    if (needsBathService && bathServiceId && bathServiceLabel.trim() && bathPriceValue !== null) {
      selections.push({
        kind: "bath",
        catalogItemId: bathServiceId,
        label: bathServiceLabel.trim(),
        unitPrice: bathPriceValue
      });
    }

    if (needsTrimService && trimServiceId && trimServiceLabel.trim() && trimPriceValue !== null) {
      selections.push({
        kind: "trim",
        catalogItemId: trimServiceId,
        label: trimServiceLabel.trim(),
        unitPrice: trimPriceValue
      });
    }

    return selections;
  }, [
    bathServiceId,
    bathServiceLabel,
    bathServicePrice,
    needsBathService,
    needsTrimService,
    trimServiceId,
    trimServiceLabel,
    trimServicePrice
  ]);

  const groomingPreviewMeta = useMemo(
    () => (groomingMode ? buildGroomingMeta(groomingMode, groomingSelections) : null),
    [groomingMode, groomingSelections]
  );

  const groupedPackageBalances = useMemo(
    () => groupCustomerPackageBalances(packageBalances),
    [packageBalances]
  );

  const selectedPackageBalance = useMemo(
    () =>
      groupedPackageBalances.find((item) => item.customerPackageId === selectedCustomerPackageId) ?? null,
    [groupedPackageBalances, selectedCustomerPackageId]
  );

  const selectedPackageUsageItems = useMemo(
    () =>
      packageUsageSelections.flatMap((selection) => {
        const item = selectedPackageBalance?.items.find(
          (candidate) => candidate.packageItemId === selection.packageItemId
        );
        if (!item) {
          return [];
        }

        const quantity = parseNonNegativeCurrency(selection.quantity);
        if (quantity === null || quantity <= 0) {
          return [];
        }

        return [
          {
            packageItemId: item.packageItemId,
            packageItemLabel: item.itemName,
            quantity
          } satisfies PackageUsageItem
        ];
      }),
    [packageUsageSelections, selectedPackageBalance]
  );
  const selectedPackageUsageIds = useMemo(
    () =>
      packageUsageSelections
        .map((selection) => selection.packageItemId)
        .filter((value): value is string => Boolean(value)),
    [packageUsageSelections]
  );

  const supportsPackageBilling = Boolean(customerId && petId);
  const supportsServiceBilling = moduleVariant !== "grooming";

  const updatePackageUsageSelection = useCallback(
    (selectionId: string, field: "packageItemId" | "quantity", value: string) => {
      setPackageUsageSelections((current) =>
        current.map((selection) =>
          selection.id === selectionId ? { ...selection, [field]: value } : selection
        )
      );
    },
    []
  );

  const addPackageUsageSelection = useCallback(() => {
    setPackageUsageSelections((current) => [...current, createEmptyPackageUsageSelection()]);
  }, [createEmptyPackageUsageSelection]);

  const removePackageUsageSelection = useCallback(
    (selectionId: string) => {
      setPackageUsageSelections((current) => {
        const nextSelections = current.filter((selection) => selection.id !== selectionId);
        return nextSelections.length > 0
          ? nextSelections
          : [createEmptyPackageUsageSelection()];
      });
    },
    [createEmptyPackageUsageSelection]
  );

  useEffect(() => {
    if (!selectedCustomerPackageId) {
      return;
    }

    if (!groupedPackageBalances.some((item) => item.customerPackageId === selectedCustomerPackageId)) {
      setSelectedCustomerPackageId("");
      setPackageUsageSelections([createEmptyPackageUsageSelection()]);
    }
  }, [createEmptyPackageUsageSelection, groupedPackageBalances, selectedCustomerPackageId]);

  useEffect(() => {
    if (!selectedPackageBalance) {
      setPackageUsageSelections((current) =>
        current.length === 1 && !current[0]?.packageItemId
          ? current
          : [createEmptyPackageUsageSelection()]
      );
      return;
    }

    setPackageUsageSelections((current) => {
      const nextSelections = current.filter((selection) => {
        if (!selection.packageItemId) {
          return true;
        }

        return selectedPackageBalance.items.some(
          (item) => item.packageItemId === selection.packageItemId
        );
      });

      return nextSelections.length > 0
        ? nextSelections
        : [createEmptyPackageUsageSelection()];
    });
  }, [createEmptyPackageUsageSelection, selectedPackageBalance]);

  const professionalNameMap = useMemo(() => createProfessionalNameMap(professionals), [professionals]);

  const appointmentViewModels = useMemo(() => {
    return appointments.flatMap((appointment) => {
      const startDate = parseDate(appointment.scheduled_start);
      const endDate = parseDate(appointment.scheduled_end);
      if (!startDate || !endDate) return [];

      const customerName = firstRelationItem(appointment.customers)?.full_name ?? "Tutor não informado";
      const petName = firstRelationItem(appointment.pets)?.name ?? "Pet não informado";
      const queueName = queueLabel(appointment.appointment_type);
      const professionalName = formatProfessionalName(appointment.professional_id, professionalNameMap, {
        unassignedLabel: "Não atribuído"
      });
      const typeName = typeLabel(appointment.appointment_type);
      const parsedNotes =
        appointment.appointment_type === "grooming"
          ? parseGroomingRecord(appointment, appointment.notes)
          : { meta: null, freeformNotes: appointment.notes ?? "" };
      const groomingLines = groomingSummaryLines(parsedNotes.meta);
      const packageUsageSummary = formatPackageUsageSummary(normalizePackageUsageItems(appointment));
      const billingSummary =
        appointment.billing_mode === "service"
          ? [
              billingModeLabel("service"),
              appointment.service_label,
              appointment.service_unit_price !== null
                ? formatCurrency(toNumber(appointment.service_unit_price))
                : null
            ]
              .filter((item): item is string => Boolean(item))
              .join(" | ")
          : appointment.billing_mode === "package"
            ? [
                billingModeLabel("package"),
                packageUsageSummary || null
              ]
                .filter((item): item is string => Boolean(item))
                .join(" | ")
            : appointment.billing_mode === "grooming" && parsedNotes.meta
              ? `${billingModeLabel("grooming")} | ${formatCurrency(parsedNotes.meta.total)}`
              : null;
      const searchIndex = [
        customerName,
        petName,
        typeName,
        queueName,
        professionalName,
        parsedNotes.freeformNotes,
        groomingLines.join(" "),
        billingSummary ?? "",
        appointment.cancellation_reason ?? "",
        toDateLabel(startDate),
        toDateTimeLabel(appointment.scheduled_start)
      ]
        .join(" ")
        .toLowerCase();

      return [
        {
          ...appointment,
          startDate,
          endDate,
          dateKey: toDateKey(startDate),
          petName,
          customerName,
          queueName,
          professionalName,
          typeName,
          displayNotes: parsedNotes.freeformNotes || null,
          groomingMeta: parsedNotes.meta,
          billingSummary,
          searchIndex
        } satisfies AppointmentViewModel
      ];
    });
  }, [appointments, professionalNameMap]);

  const agendaView = useMemo(() => {
    const queueSet = new Set<string>();
    const professionalSet = new Set<string>();

    for (const appointment of appointmentViewModels) {
      queueSet.add(appointment.queueName);
      professionalSet.add(appointment.professionalName);
    }

    const today = startOfDay(new Date());
    const tomorrow = addDays(today, 1);
    const dayAfterTomorrow = addDays(tomorrow, 1);
    const weekEnd = addDays(today, 7);
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    const normalizedSearch = deferredSearch.trim().toLowerCase();
    const filteredAppointments: AppointmentViewModel[] = [];
    const shouldBuildBoard = viewMode === "board";
    const shouldBuildTimeline = viewMode === "timeline";
    const groupedByQueueMap = shouldBuildBoard
      ? new Map<string, AppointmentViewModel[]>()
      : null;
    const timelineMap = shouldBuildTimeline
      ? new Map<string, { dateLabel: string; items: AppointmentViewModel[] }>()
      : null;
    const kpis = {
      scheduled: 0,
      inProgress: 0,
      completed: 0,
      cancelled: 0
    };

    for (const appointment of appointmentViewModels) {
      if (queueFilter !== "all" && appointment.queueName !== queueFilter) continue;
      if (professionalFilter !== "all" && appointment.professionalName !== professionalFilter) continue;
      if (effectiveTypeFilter !== "all" && appointment.appointment_type !== effectiveTypeFilter) continue;
      if (statusFilter !== "all" && appointment.status !== statusFilter) continue;

      if (dateFilter === "today" && !(appointment.startDate >= today && appointment.startDate < tomorrow)) continue;
      if (dateFilter === "tomorrow" && !(appointment.startDate >= tomorrow && appointment.startDate < dayAfterTomorrow)) continue;
      if (dateFilter === "week" && !(appointment.startDate >= today && appointment.startDate < weekEnd)) continue;
      if (dateFilter === "month" && !(appointment.startDate >= today && appointment.startDate < monthEnd)) continue;
      if (dateFilter === "specific" && appointment.dateKey !== selectedDate) continue;
      if (normalizedSearch && !appointment.searchIndex.includes(normalizedSearch)) continue;

      filteredAppointments.push(appointment);

      if (appointment.status === "scheduled") kpis.scheduled += 1;
      else if (appointment.status === "in_progress") kpis.inProgress += 1;
      else if (appointment.status === "completed") kpis.completed += 1;
      else kpis.cancelled += 1;

      if (groupedByQueueMap) {
        const queueItems = groupedByQueueMap.get(appointment.queueName) ?? [];
        queueItems.push(appointment);
        groupedByQueueMap.set(appointment.queueName, queueItems);
      }

      if (timelineMap) {
        const timelineEntry = timelineMap.get(appointment.dateKey);
        if (timelineEntry) {
          timelineEntry.items.push(appointment);
        } else {
          timelineMap.set(appointment.dateKey, {
            dateLabel: toDateLabel(appointment.startDate),
            items: [appointment]
          });
        }
      }
    }

    const groupedByQueue = groupedByQueueMap
      ? queueFilter === "all"
        ? Array.from(groupedByQueueMap.entries()).map(([queue, items]) => ({ queue, items }))
        : [{ queue: queueFilter, items: groupedByQueueMap.get(queueFilter) ?? [] }]
      : [];

    if (groupedByQueueMap && groupedByQueue.length === 0) {
      groupedByQueue.push({
        queue: moduleConfig.fixedType ? queueLabel(moduleConfig.fixedType) : "Agenda geral",
        items: []
      });
    }

    const timelineGroups = timelineMap
      ? Array.from(timelineMap.entries()).map(([dateKey, value]) => ({
          dateKey,
          dateLabel: value.dateLabel,
          items: value.items
        }))
      : [];

    return {
      queueOptions: ["all", ...Array.from(queueSet)],
      professionalOptions: ["all", ...Array.from(professionalSet)],
      filteredAppointments,
      groupedByQueue,
      timelineGroups,
      kpis
    };
  }, [
    appointmentViewModels,
    dateFilter,
    deferredSearch,
    moduleConfig.fixedType,
    professionalFilter,
    queueFilter,
    selectedDate,
    statusFilter,
    effectiveTypeFilter,
    viewMode
  ]);

  const {
    queueOptions,
    professionalOptions,
    filteredAppointments,
    groupedByQueue,
    timelineGroups,
    kpis
  } = agendaView;

  const appointmentsById = useMemo(() => {
    return new Map(appointments.map((item) => [item.id, item]));
  }, [appointments]);

  const rescheduleAppointment = rescheduleId ? appointmentsById.get(rescheduleId) ?? null : null;
  const cancelAppointment = cancelId ? appointmentsById.get(cancelId) ?? null : null;
  const deleteAppointment = deleteId ? appointmentsById.get(deleteId) ?? null : null;
  const hasActiveFilters =
    dateFilter !== defaultDateFilter ||
    queueFilter !== "all" ||
    professionalFilter !== "all" ||
    effectiveTypeFilter !== (moduleConfig.fixedType ?? "all") ||
    statusFilter !== "all" ||
    searchTerm.trim().length > 0;

  const periodLabel = useMemo(() => {
    if (dateFilter === "today") return "Hoje";
    if (dateFilter === "tomorrow") return "Amanhã";
    if (dateFilter === "week") return "Próximos 7 dias";
    if (dateFilter === "month") return "Este mês";
    if (dateFilter === "specific") {
      const selected = fromDateKey(selectedDate);
      return selected ? toLongDateLabel(selected) : "Data específica";
    }
    return "Todos os períodos";
  }, [dateFilter, selectedDate]);

  const exportRows = useMemo(
    () =>
      filteredAppointments.map((appointment) => [
        toDateTimeLabel(appointment.scheduled_start),
        toTimeLabel(appointment.scheduled_end),
        appointment.customerName,
        appointment.petName,
        appointment.typeName,
        appointment.queueName,
        appointment.professionalName,
        statusLabel(appointment.status, moduleConfig.variant),
        [
          ...groomingSummaryLines(appointment.groomingMeta),
          appointment.displayNotes ? `Observações: ${appointment.displayNotes}` : null
        ]
          .filter((item): item is string => Boolean(item))
          .join(" | "),
        appointment.cancellation_reason ?? ""
      ]),
    [filteredAppointments, moduleConfig.variant]
  );

  const exportFileLabel = useMemo(() => {
    if (dateFilter === "specific") return sanitizeFileSegment(selectedDate);
    return sanitizeFileSegment(periodLabel);
  }, [dateFilter, periodLabel, selectedDate]);

  const resetCreateForm = useCallback((dateKey?: string | null, startValue?: string | null, endValue?: string | null) => {
    const nextWindow = buildCreateWindow(dateKey ?? selectedDate, startValue, endValue);
    setCustomerId("");
    setCustomerLabel("");
    setPetId("");
    setPetLabel("");
    setAppointmentType(moduleConfig.fixedType ?? "consultation");
    setBillingMode(moduleVariant === "grooming" ? "grooming" : "none");
    setServiceCatalogItemId("");
    setServiceCatalogItemLabel("");
    setServiceUnitPrice("");
    setSelectedCustomerPackageId("");
    setPackageUsageSelections([createEmptyPackageUsageSelection()]);
    setProfessionalId("");
    setProfessionalLabel("");
    setScheduledStart(nextWindow.start);
    setScheduledEnd(nextWindow.end);
    setGroomingMode("");
    setBathServiceId("");
    setBathServiceLabel("");
    setBathServicePrice("");
    setTrimServiceId("");
    setTrimServiceLabel("");
    setTrimServicePrice("");
    setNotes("");
    setFollowUpOfAppointmentId("");
  }, [createEmptyPackageUsageSelection, moduleConfig.fixedType, moduleVariant, selectedDate]);

  const openCreateModal = useCallback((options?: {
    dateKey?: string | null;
    startValue?: string | null;
    endValue?: string | null;
  }) => {
    const normalizedDate = normalizeDateInput(options?.dateKey);
    if (normalizedDate) {
      setSelectedDate(normalizedDate);
      setDateFilter("specific");
    }
    resetCreateForm(options?.dateKey, options?.startValue, options?.endValue);
    setCreateOpen(true);
  }, [resetCreateForm]);

  useEffect(() => {
    if (!openCreateOnLoad) return;

    const signature = JSON.stringify({
      initialDate: normalizeDateInput(initialDate) ?? initialSelectedDate,
      initialStart: normalizeDateTimeInput(initialStart),
      initialEnd: normalizeDateTimeInput(initialEnd),
      initialCustomerId,
      initialPetId,
      initialAppointmentType,
      initialFollowUpOfAppointmentId
    });

    if (autoCreateSignatureRef.current === signature) return;
    autoCreateSignatureRef.current = signature;

    openCreateModal({
      dateKey: normalizeDateInput(initialDate) ?? initialSelectedDate,
      startValue: initialStart,
      endValue: initialEnd
    });

    if (initialCustomerId) {
      setCustomerId(initialCustomerId);
      setCustomerLabel(initialCustomerLabel ?? "");
    }

    if (initialPetId) {
      setPetId(initialPetId);
      setPetLabel(initialPetLabel ?? "");
    }

    if (!moduleConfig.fixedType && initialAppointmentType) {
      setAppointmentType(initialAppointmentType);
    }

    if (initialFollowUpOfAppointmentId) {
      setFollowUpOfAppointmentId(initialFollowUpOfAppointmentId);
    }

    if (typeof window !== "undefined") {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete("novo");
      nextUrl.searchParams.delete("inicio");
      nextUrl.searchParams.delete("fim");
      nextUrl.searchParams.delete("customerId");
      nextUrl.searchParams.delete("customerLabel");
      nextUrl.searchParams.delete("petId");
      nextUrl.searchParams.delete("petLabel");
      nextUrl.searchParams.delete("type");
      nextUrl.searchParams.delete("followUpOf");
      window.history.replaceState({}, "", nextUrl.toString());
    }
  }, [
    initialAppointmentType,
    initialCustomerId,
    initialCustomerLabel,
    initialDate,
    initialEnd,
    initialFollowUpOfAppointmentId,
    initialPetId,
    initialPetLabel,
    initialSelectedDate,
    initialStart,
    moduleConfig.fixedType,
    openCreateModal,
    openCreateOnLoad
  ]);

  function clearFilters() {
    setSearchTerm("");
    setDateFilter(defaultDateFilter);
    setSelectedDate(toDateKey(new Date()));
    setQueueFilter("all");
    setProfessionalFilter("all");
    setTypeFilter(moduleConfig.fixedType ?? "all");
    setStatusFilter("all");
  }

  async function exportAgendaCsv() {
    const { buildCsvContent } = await import("@/lib/schedule-export");
    const csv = buildCsvContent(
      [
        "Início",
        "Fim",
        "Tutor",
        "Pet",
        "Tipo",
        "Fila",
        "Profissional",
        "Status",
        "Observações",
        "Motivo cancelamento"
      ],
      exportRows
    );

    downloadTextFile(
      `${moduleConfig.exportPrefix}-${exportFileLabel}.csv`,
      csv,
      "text/csv;charset=utf-8;"
    );
  }

  async function exportAgendaIcs() {
    const { buildIcsCalendar } = await import("@/lib/schedule-export");
    const ics = buildIcsCalendar(
      filteredAppointments.map((appointment) => ({
        uid: `${moduleConfig.exportPrefix}-${appointment.id}`,
        title: `${appointment.typeName} - ${appointment.petName}`,
        start: appointment.startDate,
        end: appointment.endDate,
        description: [
          `Tutor: ${appointment.customerName}`,
          `Fila: ${appointment.queueName}`,
          `Profissional: ${appointment.professionalName}`,
          `Status: ${statusLabel(appointment.status, moduleConfig.variant)}`,
          ...groomingSummaryLines(appointment.groomingMeta),
            appointment.displayNotes ? `Observações: ${appointment.displayNotes}` : null,
          appointment.cancellation_reason ? `Motivo do cancelamento: ${appointment.cancellation_reason}` : null
        ]
          .filter((item): item is string => Boolean(item))
          .join("\n"),
        location: appointment.queueName,
        categories: [appointment.typeName, appointment.queueName],
        status: appointment.status === "cancelled" ? "cancelled" : "confirmed"
      })),
      {
        calendarName: moduleConfig.calendarName(clinicName)
      }
    );

    downloadTextFile(
      `${moduleConfig.exportPrefix}-${exportFileLabel}.ics`,
      ics,
      "text/calendar;charset=utf-8;"
    );
  }

  async function exportAgendaPdf() {
    setErrorMessage(null);
    const generatedAt = new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short"
    }).format(new Date());

    try {
      const { exportTablePdf } = await import("@/lib/pdf-export");
      await exportTablePdf({
        filename: `${moduleConfig.exportPrefix}-${exportFileLabel}.pdf`,
        title: moduleConfig.exportTitle(clinicName),
        subtitle: `${periodLabel} • ${filteredAppointments.length} ${moduleConfig.recordCountLabel} • Gerado em ${generatedAt}`,
        headers: [
          "Início",
          "Fim",
          "Tutor",
          "Pet",
          "Tipo",
          "Fila",
          "Profissional",
          "Status",
          "Detalhes"
        ],
        rows: filteredAppointments.map((appointment) => [
          toDateTimeLabel(appointment.scheduled_start),
          toTimeLabel(appointment.scheduled_end),
          appointment.customerName,
          appointment.petName,
          appointment.typeName,
          appointment.queueName,
          appointment.professionalName,
          statusLabel(appointment.status, moduleConfig.variant),
          [
            ...groomingSummaryLines(appointment.groomingMeta),
            appointment.displayNotes ? `Observações: ${appointment.displayNotes}` : null,
            appointment.cancellation_reason
              ? `Motivo do cancelamento: ${appointment.cancellation_reason}`
              : null
          ]
            .filter((item): item is string => Boolean(item))
            .join("\n") || "-"
        ]),
        emptyMessage: moduleConfig.emptyExportMessage,
        orientation: "landscape"
      });
    } catch (error) {
      console.error(error);
      setErrorMessage(moduleConfig.pdfErrorMessage);
    }
  }

  async function updateStatus(
    appointment: AppointmentRow,
    nextStatus: AppointmentStatus,
    reason?: string
  ) {
    if (!canWriteAgenda || !supabase) return;
    setProcessingId(appointment.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { data, error } = await supabase.rpc("set_appointment_workflow_status", {
      p_appointment_id: appointment.id,
      p_next_status: nextStatus,
      p_cancellation_reason: nextStatus === "cancelled" ? reason ?? null : null
    });

    setProcessingId(null);

    if (error) {
      setErrorMessage(mapDbError(error.message, moduleConfig.updateErrorMessage));
      return;
    }

    const result = (data ?? null) as
      | {
          financialQuoteId?: string | null;
          customerPackageId?: string | null;
          packageUsageCount?: number | null;
        }
      | null;
    const successParts = [`Status atualizado para ${statusLabel(nextStatus, moduleConfig.variant)}.`];
    if (result?.financialQuoteId) {
      successParts.push("O financeiro foi lançado automaticamente.");
    }
    if (result?.customerPackageId) {
      successParts.push(formatPackageConsumptionFeedback(result.packageUsageCount));
    }
    setSuccessMessage(successParts.join(" "));
    cacheRef.current = null;
    await loadData(true);
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!canWriteAgenda) {
      setErrorMessage(moduleConfig.createPermissionMessage);
      return;
    }
    if (!supabase) return;
    if (!customerId || !petId) {
      setErrorMessage(moduleConfig.createSelectionMessage);
      return;
    }

    const startDate = parseDate(scheduledStart);
    const endDate = parseDate(scheduledEnd);
    if (!startDate || !endDate || endDate <= startDate) {
      setErrorMessage("Horário inválido. Revise início e fim.");
      return;
    }

    const packageUsageRows =
      billingMode === "package"
        ? packageUsageSelections.map((selection) => {
            const item = selectedPackageBalance?.items.find(
              (candidate) => candidate.packageItemId === selection.packageItemId
            );
            const quantity = parseNonNegativeCurrency(selection.quantity);

            return {
              selection,
              item,
              quantity
            };
          })
        : [];

    if (billingMode === "service") {
      if (!serviceCatalogItemId || !serviceCatalogItemLabel.trim()) {
        setErrorMessage("Selecione o serviço do catálogo para lançar no financeiro.");
        return;
      }

      if (parseNonNegativeCurrency(serviceUnitPrice) === null) {
        setErrorMessage("Informe um preço válido para o serviço vinculado.");
        return;
      }
    }

    if (billingMode === "package") {
      if (!selectedCustomerPackageId || !selectedPackageBalance) {
        setErrorMessage("Selecione o pacote ativo que será consumido.");
        return;
      }

      const usedIds = new Set<string>();
      if (packageUsageRows.length === 0) {
        setErrorMessage("Adicione pelo menos um item do pacote para consumir neste atendimento.");
        return;
      }

      for (const row of packageUsageRows) {
        if (!row.selection.packageItemId || !row.item) {
          setErrorMessage("Selecione todos os itens do pacote que serão consumidos.");
          return;
        }

        if (row.quantity === null || row.quantity <= 0) {
          setErrorMessage("Informe uma quantidade válida para cada item consumido do pacote.");
          return;
        }

        if (usedIds.has(row.selection.packageItemId)) {
          setErrorMessage("Cada item do pacote pode ser lançado apenas uma vez por atendimento.");
          return;
        }

        usedIds.add(row.selection.packageItemId);

        if (row.item.remainingQuantity < row.quantity) {
          setErrorMessage(
            `O saldo disponível de ${row.item.itemName} não é suficiente para este atendimento.`
          );
          return;
        }
      }
    }

    if (moduleVariant === "grooming" && billingMode !== "package") {
      if (!groomingMode) {
        setErrorMessage("Escolha se o atendimento será Banho, Tosa ou Banho e Tosa.");
        return;
      }

      if (needsBathService && !bathServiceId) {
        setErrorMessage("Selecione o serviço de banho para precificar o atendimento.");
        return;
      }

      if (needsTrimService && !trimServiceId) {
        setErrorMessage("Selecione o serviço de tosa para precificar o atendimento.");
        return;
      }

      if (needsBathService && parseNonNegativeCurrency(bathServicePrice) === null) {
        setErrorMessage("Informe um preço válido para o banho.");
        return;
      }

      if (needsTrimService && parseNonNegativeCurrency(trimServicePrice) === null) {
        setErrorMessage("Informe um preço válido para a tosa.");
        return;
      }

      if (!groomingPreviewMeta || groomingPreviewMeta.selections.length === 0) {
        setErrorMessage("Defina pelo menos um serviço antes de salvar o banho e tosa.");
        return;
      }
    }

    const trimmedNotes = notes.trim();
    const structuredGroomingPayload =
      moduleVariant === "grooming" && billingMode !== "package"
        ? buildStructuredGroomingPayload(groomingPreviewMeta)
        : null;
    const servicePriceValue = parseNonNegativeCurrency(serviceUnitPrice);
    const normalizedPackageUsageItems =
      billingMode === "package"
        ? packageUsageRows
            .filter(
              (row): row is typeof row & {
                item: NonNullable<typeof row.item>;
                quantity: number;
              } => Boolean(row.item) && typeof row.quantity === "number" && row.quantity > 0
            )
            .map((row) => ({
              packageItemId: row.item.packageItemId,
              packageItemLabel: row.item.itemName,
              quantity: row.quantity
            }))
        : [];
    const firstPackageUsage = normalizedPackageUsageItems[0] ?? null;

    let insertPayload: Record<string, unknown> = {
      clinic_id: clinicId,
      customer_id: customerId,
      pet_id: petId,
      professional_id: professionalId.trim() || null,
      appointment_type: appointmentType,
      scheduled_start: startDate.toISOString(),
      scheduled_end: endDate.toISOString(),
      notes: trimmedNotes || null,
      billing_mode: billingMode,
      service_catalog_item_id: billingMode === "service" ? serviceCatalogItemId : null,
      service_label:
        billingMode === "service" ? serviceCatalogItemLabel.trim() || null : null,
      service_unit_price: billingMode === "service" ? servicePriceValue : null,
      customer_package_id: billingMode === "package" ? selectedCustomerPackageId : null,
      package_item_id: billingMode === "package" ? firstPackageUsage?.packageItemId ?? null : null,
      package_item_label:
        billingMode === "package" ? firstPackageUsage?.packageItemLabel ?? null : null,
      package_usage_quantity: billingMode === "package" ? firstPackageUsage?.quantity ?? null : null,
      package_usage_items: billingMode === "package" ? normalizedPackageUsageItems : [],
      follow_up_of_appointment_id: followUpOfAppointmentId || null,
      created_by: currentUserId
    };

    if (moduleVariant === "grooming" && structuredGroomingPayload) {
      insertPayload = {
        ...insertPayload,
        ...structuredGroomingPayload
      };
    }

    let { error } = await supabase.from("appointments").insert(insertPayload);

    if (
      error &&
      moduleVariant === "grooming" &&
      structuredGroomingPayload &&
      isMissingColumnError(error, GROOMING_STRUCTURED_COLUMNS)
    ) {
      const legacyPayload = {
        clinic_id: clinicId,
        customer_id: customerId,
        pet_id: petId,
        professional_id: professionalId.trim() || null,
        appointment_type: appointmentType,
        scheduled_start: startDate.toISOString(),
        scheduled_end: endDate.toISOString(),
        notes: serializeGroomingNotes(groomingPreviewMeta, trimmedNotes) || null,
        created_by: currentUserId
      };

      ({ error } = await supabase.from("appointments").insert(legacyPayload));
    }

    if (
      error &&
      isMissingColumnError(error, APPOINTMENT_WORKFLOW_COLUMNS) &&
      billingMode === "none" &&
      !followUpOfAppointmentId
    ) {
      const legacyPayload = {
        clinic_id: clinicId,
        customer_id: customerId,
        pet_id: petId,
        professional_id: professionalId.trim() || null,
        appointment_type: appointmentType,
        scheduled_start: startDate.toISOString(),
        scheduled_end: endDate.toISOString(),
        notes:
          moduleVariant === "grooming"
            ? serializeGroomingNotes(groomingPreviewMeta, trimmedNotes) || null
            : trimmedNotes || null,
        created_by: currentUserId
      };

      ({ error } = await supabase.from("appointments").insert(legacyPayload));
    }

    if (error) {
      setErrorMessage(mapDbError(error.message, moduleConfig.createErrorMessage));
      return;
    }

    setCreateOpen(false);
    resetCreateForm();
    setSuccessMessage(moduleConfig.createSuccessMessage);
    cacheRef.current = null;
    await loadData(true);
  }

  async function handleReschedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWriteAgenda || !supabase || !rescheduleAppointment) return;

    const startDate = parseDate(rescheduleStart);
    const endDate = parseDate(rescheduleEnd);
    if (!startDate || !endDate || endDate <= startDate) {
      setErrorMessage("Horário inválido para remarcação.");
      return;
    }

    if (
      rescheduleAppointment.status === "completed" &&
      (rescheduleAppointment.financial_quote_id || rescheduleAppointment.customer_package_id)
    ) {
      setErrorMessage(
        "Este atendimento já gerou financeiro ou consumiu pacote. Crie um novo agendamento em vez de remarcar."
      );
      return;
    }

    setProcessingId(rescheduleAppointment.id);
    const payload: {
      scheduled_start: string;
      scheduled_end: string;
      professional_id: string | null;
      status?: AppointmentStatus;
      cancellation_reason?: string | null;
    } = {
      scheduled_start: startDate.toISOString(),
      scheduled_end: endDate.toISOString(),
      professional_id: rescheduleProfessional.trim() || null
    };

    if (rescheduleAppointment.status === "completed" || rescheduleAppointment.status === "cancelled") {
      payload.status = "scheduled";
      payload.cancellation_reason = null;
    }

    const { error } = await supabase
      .from("appointments")
      .update(payload)
      .eq("clinic_id", clinicId)
      .eq("id", rescheduleAppointment.id);

    setProcessingId(null);
    if (error) {
      setErrorMessage(mapDbError(error.message, moduleConfig.rescheduleErrorMessage));
      return;
    }

    setRescheduleId(null);
    setSuccessMessage(moduleConfig.rescheduleSuccessMessage);
    cacheRef.current = null;
    await loadData(true);
  }

  async function handleCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cancelAppointment) return;
    const reason = cancelReason.trim();
    if (reason.length < 3) {
      setErrorMessage("Motivo do cancelamento deve ter ao menos 3 caracteres.");
      return;
    }
    await updateStatus(cancelAppointment, "cancelled", reason);
    setCancelId(null);
    setCancelReason("");
  }

  async function handleDeleteAppointment() {
    if (!supabase || !canWriteAgenda || !deleteAppointment) return;

    setProcessingId(deleteAppointment.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { error } = await supabase
      .from("appointments")
      .delete()
      .eq("clinic_id", clinicId)
      .eq("id", deleteAppointment.id);

    setProcessingId(null);
    if (error) {
      setErrorMessage(
        mapDbError(
          error.message,
          moduleVariant === "grooming"
            ? "Não foi possível apagar o serviço de banho e tosa."
            : "Não foi possível apagar o agendamento."
        )
      );
      return;
    }

    setDeleteId(null);
    setSuccessMessage(
      moduleVariant === "grooming"
        ? "Serviço de banho e tosa apagado com sucesso."
        : "Agendamento apagado com sucesso."
    );
    cacheRef.current = null;
    await loadData(true);
  }

  function openReschedule(appointment: AppointmentRow) {
    const start = parseDate(appointment.scheduled_start);
    const end = parseDate(appointment.scheduled_end);
    if (!start || !end) return;
    setRescheduleId(appointment.id);
    setRescheduleStart(toLocalDateTimeInput(start));
    setRescheduleEnd(toLocalDateTimeInput(end));
    setRescheduleProfessional(appointment.professional_id ?? "");
    setRescheduleProfessionalLabel(
      formatProfessionalName(appointment.professional_id, professionalNameMap, {
        unassignedLabel: "Não atribuído"
      })
    );
  }

  async function handleCreateGroomingQuote(row: AppointmentViewModel) {
    if (!supabase || !canWriteQuotes) return;

    if (row.appointment_type !== "grooming" || !row.groomingMeta || row.groomingMeta.selections.length === 0) {
      setErrorMessage("Precifique o banho e tosa antes de gerar o orçamento.");
      return;
    }

    setCreatingQuoteId(row.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { data: quoteData, error: quoteError } = await supabase
      .from("quotes")
      .insert({
        clinic_id: clinicId,
        customer_id: row.customer_id,
        pet_id: row.pet_id,
        status: "draft",
        title: `${groomingModeLabel(row.groomingMeta.mode)} - ${row.petName}`,
        notes: [
          `Origem: banho e tosa agendado para ${toDateTimeLabel(row.scheduled_start)}.`,
          row.displayNotes
        ]
          .filter((item): item is string => Boolean(item))
          .join("\n"),
        created_by: currentUserId
      })
      .select("id")
      .single();

    if (quoteError || !quoteData?.id) {
      setCreatingQuoteId(null);
      setErrorMessage("Não foi possível criar o orçamento a partir do banho e tosa.");
      return;
    }

    const quoteItemsPayload = row.groomingMeta.selections.map((selection) => ({
      clinic_id: clinicId,
      quote_id: quoteData.id,
      item_type: "grooming",
      catalog_item_id: selection.catalogItemId,
      description: selection.label,
      quantity: 1,
      unit_price: selection.unitPrice,
      item_discount: 0,
      created_by: currentUserId
    }));

    const { error: quoteItemsError } = await supabase.from("quote_items").insert(quoteItemsPayload);
    setCreatingQuoteId(null);

    if (quoteItemsError) {
      setErrorMessage(
        "Rascunho criado, mas não foi possível levar os serviços automaticamente. Revise o orçamento."
      );
    } else {
      setSuccessMessage(`Orçamento criado com ${formatCurrency(row.groomingMeta.total)} em serviços.`);
    }

    if (typeof window !== "undefined") {
      window.location.assign(`/orcamentos?quoteId=${quoteData.id}&mode=edit`);
    }
  }

  function openFinancialQuote(quoteId: string) {
    if (typeof window === "undefined") return;
    window.location.assign(`/orcamentos?quoteId=${quoteId}&mode=view`);
  }

  function openFollowUpDraft(row: AppointmentViewModel) {
    if (typeof window === "undefined") return;

    const params = new URLSearchParams({
      novo: "1",
      customerId: row.customer_id,
      customerLabel: row.customerName,
      petId: row.pet_id,
      petLabel: row.petName,
      type: "consultation",
      followUpOf: row.id
    });

    window.location.assign(`/agenda?${params.toString()}`);
  }

  function renderGroomingQuoteAction(row: AppointmentViewModel, isProcessing: boolean) {
    if (moduleVariant !== "grooming" || !canWriteQuotes || row.appointment_type !== "grooming") {
      return null;
    }

    const hasPricing = Boolean(row.groomingMeta && row.groomingMeta.selections.length > 0);

    return (
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={() => void handleCreateGroomingQuote(row)}
        disabled={!hasPricing || isProcessing || creatingQuoteId === row.id}
        title={
          hasPricing
            ? "Gerar rascunho de orçamento com os serviços deste atendimento"
            : "Defina os serviços de banho e tosa para gerar o orçamento"
        }
      >
        <Scissors size={13} /> {creatingQuoteId === row.id ? "Gerando..." : "Orçamento"}
      </Button>
    );
  }

  function renderActions(row: AppointmentViewModel) {
    if (!canWriteAgenda) return <span className={styles.muted}>Sem ação</span>;
    const isProcessing = processingId === row.id;
    const canScheduleFollowUp =
      row.appointment_type === "consultation" && row.status === "completed";
    const financeButton = row.financial_quote_id ? (
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={() => openFinancialQuote(row.financial_quote_id!)}
      >
        <ExternalLink size={13} /> Financeiro
      </Button>
    ) : null;
    const followUpButton = canScheduleFollowUp ? (
      <Button type="button" size="sm" variant="secondary" onClick={() => openFollowUpDraft(row)}>
        <Plus size={13} /> Marcar retorno
      </Button>
    ) : null;

    if (row.status === "scheduled") {
      return (
        <>
          {financeButton}
          {renderGroomingQuoteAction(row, isProcessing)}
          <Button type="button" size="sm" onClick={() => void updateStatus(row, "in_progress")} disabled={isProcessing}>
            <Play size={13} /> {moduleConfig.actionLabels.start}
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => openReschedule(row)} disabled={isProcessing}>
            <CalendarClock size={13} /> Remarcar
          </Button>
          <Button type="button" size="sm" variant="danger" onClick={() => setCancelId(row.id)} disabled={isProcessing}>
            <CircleX size={13} /> Cancelar
          </Button>
        </>
      );
    }

    if (row.status === "in_progress") {
      return (
        <>
          {financeButton}
          {renderGroomingQuoteAction(row, isProcessing)}
          <Button type="button" size="sm" onClick={() => void updateStatus(row, "completed")} disabled={isProcessing}>
            <CheckCircle2 size={13} /> {moduleConfig.actionLabels.complete}
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => openReschedule(row)} disabled={isProcessing}>
            <CalendarClock size={13} /> Remarcar
          </Button>
          <Button type="button" size="sm" variant="danger" onClick={() => setCancelId(row.id)} disabled={isProcessing}>
            <CircleX size={13} /> Cancelar
          </Button>
        </>
      );
    }

    if (row.status === "cancelled") {
      return (
        <>
          {financeButton}
          {followUpButton}
          {renderGroomingQuoteAction(row, isProcessing)}
          <Button type="button" size="sm" variant="secondary" onClick={() => void updateStatus(row, "scheduled")} disabled={isProcessing}>
            <RotateCcw size={13} /> Reabrir
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => openReschedule(row)} disabled={isProcessing}>
            <CalendarClock size={13} /> Remarcar
          </Button>
          <Button type="button" size="sm" variant="danger" onClick={() => setDeleteId(row.id)} disabled={isProcessing}>
            <Trash2 size={13} /> Apagar
          </Button>
        </>
      );
    }

    return (
      <>
        {financeButton}
        {followUpButton}
        {renderGroomingQuoteAction(row, isProcessing)}
        <Button type="button" size="sm" variant="secondary" onClick={() => void updateStatus(row, "scheduled")} disabled={isProcessing}>
          <RotateCcw size={13} /> Reabrir
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => openReschedule(row)} disabled={isProcessing}>
          <CalendarClock size={13} /> Remarcar
        </Button>
      </>
    );
  }

  function renderCard(row: AppointmentViewModel) {
    return (
      <article key={row.id} className={styles.appointmentCard}>
        <div className={styles.cardTop}>
          <div className={styles.cardEntity}>
            <strong>{row.petName}</strong>
            <span>{row.customerName}</span>
          </div>
          <Badge variant={statusVariant(row.status)}>{statusLabel(row.status, moduleConfig.variant)}</Badge>
        </div>
        <div className={styles.cardMeta}>
          <span>{toTimeLabel(row.scheduled_start)}</span>
          <span>até</span>
          <span>{toTimeLabel(row.scheduled_end)}</span>
          <span>|</span>
          <span>{row.typeName}</span>
        </div>
        <div className={styles.cardMeta}>
          <span>{row.queueName}</span>
          <span>|</span>
          <span>{row.professionalName}</span>
        </div>
        {row.groomingMeta ? (
          <div className={styles.groomingMetaRow}>
            <span className={styles.groomingTag}>{groomingModeLabel(row.groomingMeta.mode)}</span>
            {row.groomingMeta.selections.map((selection) => (
              <span key={`${row.id}-${selection.kind}`} className={styles.groomingTagMuted}>
                {`${groomingServiceKindLabel(selection.kind)}: ${selection.label}`}
              </span>
            ))}
            <span className={styles.groomingTotal}>{formatCurrency(row.groomingMeta.total)}</span>
          </div>
        ) : null}
        {row.billingSummary ? <p className={styles.cardInfo}>Cobrança: {row.billingSummary}</p> : null}
        {row.follow_up_of_appointment_id ? (
          <p className={styles.cardInfo}>Retorno vinculado a um atendimento anterior.</p>
        ) : null}
        {row.displayNotes ? <p className={styles.cardNote}>{row.displayNotes}</p> : null}
        {row.cancellation_reason ? <p className={styles.cardCancel}>Motivo: {row.cancellation_reason}</p> : null}
        <div className={styles.actionsInline}>{renderActions(row)}</div>
      </article>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={moduleConfig.breadcrumbs}
        title={moduleConfig.title}
        description={moduleConfig.description(clinicName)}
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadData(true)}
              disabled={loading || refreshing}
            >
              <RefreshCw size={15} className={refreshing ? styles.spin : undefined} /> Atualizar
            </Button>
            <Button
              type="button"
              onClick={() =>
                openCreateModal({
                  dateKey: dateFilter === "specific" ? selectedDate : initialSelectedDate
                })
              }
              disabled={!canWriteAgenda}
            >
              <Plus size={15} /> {moduleConfig.createButtonLabel}
            </Button>
          </>
        }
      />

      <MobilePageActions
        primaryAction={
          <Button
            type="button"
            onClick={() =>
              openCreateModal({
                dateKey: dateFilter === "specific" ? selectedDate : initialSelectedDate
              })
            }
            disabled={!canWriteAgenda}
          >
            <Plus size={15} /> {moduleConfig.createButtonLabel}
          </Button>
        }
        secondaryActions={[
          <Button key="refresh" type="button" variant="secondary" onClick={() => void loadData(true)} disabled={loading || refreshing}>
            <RefreshCw size={15} className={refreshing ? styles.spin : undefined} /> Atualizar
          </Button>,
          <Button key="filters" type="button" variant="secondary" onClick={() => setFiltersOpen(true)}>
            Filtros
          </Button>
        ]}
      />

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      {successMessage ? <p className={styles.success}>{successMessage}</p> : null}

      <section className={styles.kpiGrid}>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>{moduleConfig.kpiLabels.scheduled}</p>
          <p className={styles.kpiValue}>{kpis.scheduled}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>{moduleConfig.kpiLabels.inProgress}</p>
          <p className={styles.kpiValue}>{kpis.inProgress}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>{moduleConfig.kpiLabels.completed}</p>
          <p className={styles.kpiValue}>{kpis.completed}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>{moduleConfig.kpiLabels.cancelled}</p>
          <p className={styles.kpiValue}>{kpis.cancelled}</p>
        </article>
      </section>

      <Card>
        <CardHeader
          title="Filtros, foco e exportação"
          description={`Escopo atual: ${periodLabel}`}
          actions={
            hasActiveFilters ? (
              <Button type="button" variant="secondary" size="sm" onClick={clearFilters}>
                Limpar filtros
              </Button>
            ) : undefined
          }
        />
        <CardBody>
          {isMobile ? (
            <div className={styles.mobileFilterSummary}>
              <div className={styles.mobileFilterChips}>
                {searchTerm.trim() ? <Badge variant="gray">{`Busca: ${searchTerm.trim()}`}</Badge> : null}
                <Badge variant="gray">{periodLabel}</Badge>
                {statusFilter !== "all" ? (
                  <Badge variant="gray">{statusLabel(statusFilter as AppointmentStatus, moduleConfig.variant)}</Badge>
                ) : null}
                {!moduleConfig.hideTypeFilter && typeFilter !== "all" ? (
                  <Badge variant="gray">{typeLabel(typeFilter as AppointmentType)}</Badge>
                ) : null}
              </div>
              <Button type="button" variant="secondary" onClick={() => setFiltersOpen(true)}>
                Abrir filtros
              </Button>
            </div>
          ) : null}
          {!isMobile ? <div className={styles.filtersGrid}>
            <Input
              id="agenda-search"
              label="Buscar"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder={moduleConfig.searchPlaceholder}
            />
            <Select
              id="agenda-date"
              label="Período"
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value as DateFilter)}
              options={[
                { value: "today", label: "Hoje" },
                { value: "tomorrow", label: "Amanhã" },
                { value: "week", label: "Próximos 7 dias" },
                { value: "month", label: "Este mês" },
                { value: "specific", label: "Data específica" },
                { value: "all", label: "Todos" }
              ]}
            />
            <Input
              id="agenda-date-specific"
              label="Data focada"
              type="date"
              value={selectedDate}
              onChange={(event) => {
                setSelectedDate(event.target.value);
                setDateFilter("specific");
              }}
            />
            {moduleConfig.hideQueueFilter ? null : (
              <Select
                id="agenda-queue"
                label="Fila"
                value={queueFilter}
                onChange={(event) => setQueueFilter(event.target.value)}
                options={queueOptions.map((option) => ({
                  value: option,
                  label: option === "all" ? "Todas" : option
                }))}
              />
            )}
            <Select
              id="agenda-professional"
              label="Profissional"
              value={professionalFilter}
              onChange={(event) => setProfessionalFilter(event.target.value)}
              options={professionalOptions.map((option) => ({
                value: option,
                label: option === "all" ? "Todos" : option
              }))}
            />
            {moduleConfig.hideTypeFilter ? null : (
              <Select
                id="agenda-type"
                label="Tipo"
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value)}
                options={[
                  { value: "all", label: "Todos" },
                  { value: "consultation", label: "Consulta" },
                  { value: "vaccine", label: "Vacina" },
                  { value: "exam", label: "Exame" },
                  { value: "surgery", label: "Cirurgia" },
                  { value: "grooming", label: "Banho e Tosa" }
                ]}
              />
            )}
            <Select
              id="agenda-status"
              label="Status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { value: "all", label: "Todos" },
                { value: "scheduled", label: statusLabel("scheduled", moduleConfig.variant) },
                { value: "in_progress", label: statusLabel("in_progress", moduleConfig.variant) },
                { value: "completed", label: statusLabel("completed", moduleConfig.variant) },
                { value: "cancelled", label: "Cancelado" }
              ]}
            />
          </div> : null}

          <div className={styles.toolbar}>
            <div className={styles.toolbarLeft}>
              <Tabs
                value={viewMode}
                onChange={(value) => setViewMode(value as ViewMode)}
                options={[
                  { value: "board", label: "Quadro" },
                  { value: "list", label: "Lista" },
                  { value: "timeline", label: "Linha do tempo" }
                ]}
              />
              <Badge variant="blue">{filteredAppointments.length} {moduleConfig.recordCountLabel}</Badge>
              <Badge variant="gray">{periodLabel}</Badge>
            </div>
            <div className={styles.toolbarRight}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setAppointmentsCollapsed((currentValue) => !currentValue)}
                aria-expanded={!appointmentsCollapsed}
                aria-label={appointmentsCollapsed ? "Expandir listagem" : "Recolher listagem"}
                title={appointmentsCollapsed ? "Expandir listagem" : "Recolher listagem"}
              >
                {appointmentsCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => void exportAgendaPdf()}>
                <Download size={14} /> PDF
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={exportAgendaCsv}>
                <Download size={14} /> CSV
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={exportAgendaIcs}>
                <Download size={14} /> ICS
              </Button>
              <span className={styles.exportStamp}>{exportFileLabel}</span>
            </div>
          </div>
        </CardBody>
      </Card>

      <Drawer
        open={filtersOpen}
        title="Filtros"
        subtitle={`Escopo atual: ${periodLabel}`}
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
                  clearFilters();
                  setFiltersOpen(false);
                }}
              >
                Limpar filtros
              </Button>
            ) : null}
          </>
        }
      >
        <div className={styles.mobileDrawerStack}>
          <Input
            id="agenda-search-mobile"
            label="Buscar"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder={moduleConfig.searchPlaceholder}
          />
          <Select
            id="agenda-date-mobile"
            label="Período"
            value={dateFilter}
            onChange={(event) => setDateFilter(event.target.value as DateFilter)}
            options={[
              { value: "today", label: "Hoje" },
              { value: "tomorrow", label: "Amanhã" },
              { value: "week", label: "Próximos 7 dias" },
              { value: "month", label: "Este mês" },
              { value: "specific", label: "Data específica" },
              { value: "all", label: "Todos" }
            ]}
          />
          <Input
            id="agenda-date-specific-mobile"
            label="Data focada"
            type="date"
            value={selectedDate}
            onChange={(event) => {
              setSelectedDate(event.target.value);
              setDateFilter("specific");
            }}
          />
          {moduleConfig.hideQueueFilter ? null : (
            <Select
              id="agenda-queue-mobile"
              label="Fila"
              value={queueFilter}
              onChange={(event) => setQueueFilter(event.target.value)}
              options={queueOptions.map((option) => ({
                value: option,
                label: option === "all" ? "Todas" : option
              }))}
            />
          )}
          <Select
            id="agenda-professional-mobile"
            label="Profissional"
            value={professionalFilter}
            onChange={(event) => setProfessionalFilter(event.target.value)}
            options={professionalOptions.map((option) => ({
              value: option,
              label: option === "all" ? "Todos" : option
            }))}
          />
          {moduleConfig.hideTypeFilter ? null : (
            <Select
              id="agenda-type-mobile"
              label="Tipo"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              options={[
                { value: "all", label: "Todos" },
                { value: "consultation", label: "Consulta" },
                { value: "vaccine", label: "Vacina" },
                { value: "exam", label: "Exame" },
                { value: "surgery", label: "Cirurgia" },
                { value: "grooming", label: "Banho e Tosa" }
              ]}
            />
          )}
          <Select
            id="agenda-status-mobile"
            label="Status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            options={[
              { value: "all", label: "Todos" },
              { value: "scheduled", label: statusLabel("scheduled", moduleConfig.variant) },
              { value: "in_progress", label: statusLabel("in_progress", moduleConfig.variant) },
              { value: "completed", label: statusLabel("completed", moduleConfig.variant) },
              { value: "cancelled", label: "Cancelado" }
            ]}
          />
        </div>
      </Drawer>

      {!appointmentsCollapsed && viewMode === "board" ? (
        <section className={styles.board}>
          {groupedByQueue.map((column) => (
            <article key={column.queue} className={styles.column}>
              <header className={styles.columnHeader}>
                <span>{column.queue}</span>
                <Badge variant="gray">{column.items.length}</Badge>
              </header>
              <div className={styles.columnBody}>
                {column.items.length === 0 ? (
                  <p className={styles.muted}>{loading ? "Carregando..." : moduleConfig.emptyColumnMessage}</p>
                ) : (
                  column.items.map((item) => renderCard(item))
                )}
              </div>
            </article>
          ))}
        </section>
      ) : null}

      {!appointmentsCollapsed && viewMode === "list" ? (
        <>
          <div className={styles.tableDesktop}>
            <DataTable
              data={filteredAppointments}
              totalLabel={moduleConfig.listTotalLabel(filteredAppointments.length)}
              emptyMessage={loading ? moduleConfig.loadingListMessage : moduleConfig.emptyListMessage}
              mobileLayout={{
                title: (row) => row.petName,
                subtitle: (row) => row.customerName,
                badges: (row) => (
                  <Badge variant={statusVariant(row.status)}>
                    {statusLabel(row.status, moduleConfig.variant)}
                  </Badge>
                ),
                fields: [
                  {
                    label: "Janela",
                    render: (row) => (
                      <div className={styles.entityCell}>
                        <strong>{toDateTimeLabel(row.scheduled_start)}</strong>
                        <span>até {toDateTimeLabel(row.scheduled_end)}</span>
                      </div>
                    )
                  },
                  {
                    label: "Tipo / Fila",
                    render: (row) => (
                      <div className={styles.entityCell}>
                        <strong>{row.typeName}</strong>
                        <span>{row.queueName}</span>
                      </div>
                    )
                  },
                  {
                    label: "Profissional",
                    render: (row) => row.professionalName,
                    hideIfEmpty: false
                  }
                ],
                actions: (row) => <div className={styles.actionsInline}>{renderActions(row)}</div>
              }}
              columns={[
                {
                  key: "pet_id",
                  header: "Paciente",
                  render: (row) => (
                    <div className={styles.entityCell}>
                      <strong>{row.petName}</strong>
                      <span>{row.customerName}</span>
                    </div>
                  )
                },
                {
                  key: "scheduled_start",
                  header: "Janela",
                  render: (row) => (
                    <div className={styles.entityCell}>
                      <strong>{toDateTimeLabel(row.scheduled_start)}</strong>
                      <span>até {toDateTimeLabel(row.scheduled_end)}</span>
                    </div>
                  )
                },
                {
                  key: "appointment_type",
                  header: "Tipo / Fila",
                  render: (row) => (
                    <div className={styles.entityCell}>
                      <strong>{row.typeName}</strong>
                      <span>{row.queueName}</span>
                      {row.groomingMeta ? (
                        <span>{`${groomingModeLabel(row.groomingMeta.mode)} | ${formatCurrency(row.groomingMeta.total)}`}</span>
                      ) : null}
                      {row.billingSummary ? <span>{row.billingSummary}</span> : null}
                    </div>
                  )
                },
                {
                  key: "professional_id",
                  header: "Profissional",
                  render: (row) => row.professionalName
                },
                {
                  key: "status",
                  header: "Status",
                  render: (row) => (
                    <Badge variant={statusVariant(row.status)}>
                      {statusLabel(row.status, moduleConfig.variant)}
                    </Badge>
                  )
                },
                {
                  key: "id",
                  header: "Ações",
                  render: (row) => <div className={styles.actionsInline}>{renderActions(row)}</div>
                }
              ]}
            />
          </div>

          <div className={styles.mobileList}>
            {filteredAppointments.length === 0 ? (
              <p className={styles.muted}>{loading ? moduleConfig.loadingListMessage : moduleConfig.emptyListMessage}</p>
            ) : (
              filteredAppointments.map((item) => renderCard(item))
            )}
          </div>
        </>
      ) : null}

      {!appointmentsCollapsed && viewMode === "timeline" ? (
        <section className={styles.timeline}>
          {timelineGroups.length === 0 ? (
            <p className={styles.muted}>{loading ? moduleConfig.loadingListMessage : moduleConfig.emptyTimelineMessage}</p>
          ) : (
            timelineGroups.map((group) => (
              <article key={group.dateKey} className={styles.timelineDay}>
                <header className={styles.timelineDayHeader}>
                  <h3>{group.dateLabel}</h3>
                  <Badge variant="gray">{group.items.length}</Badge>
                </header>
                <div className={styles.timelineItems}>{group.items.map((item) => renderCard(item))}</div>
              </article>
            ))
          )}
        </section>
      ) : null}

      {appointmentsCollapsed ? (
        <Card>
          <CardBody>
            <p className={styles.muted}>
              Listagem recolhida. Use a seta ao lado das exportações para expandir novamente.
            </p>
          </CardBody>
        </Card>
      ) : null}

      <Modal
        open={createOpen}
        title={moduleConfig.createModalTitle}
        mobilePresentation="full-screen"
        mobileFooterSticky
        onClose={() => setCreateOpen(false)}
        panelClassName={styles.createModalPanel}
        bodyClassName={styles.createModalBody}
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Fechar
            </Button>
            <Button type="submit" form="agenda-create-form" disabled={!canWriteAgenda}>
              {moduleConfig.createSubmitLabel}
            </Button>
          </>
        }
      >
        <form id="agenda-create-form" className={styles.formGrid} onSubmit={handleCreate}>
          <AutocompleteSelect
            id="agenda-create-customer"
            label="Tutor"
            value={customerId}
            selectedLabel={customerLabel}
            onSelectedLabelChange={setCustomerLabel}
            onChange={(nextValue) => {
              setCustomerId(nextValue);
              setPetId("");
              setPetLabel("");
            }}
            onSearch={loadCustomerOptions}
            placeholder="Digite o nome do tutor"
            minSearchLength={0}
            required
            disabled={!canReadCustomers}
            noResultsText={
              canReadCustomers
                ? "Nenhum tutor encontrado"
                : "Sem permissão para ler clientes"
            }
          />
          <AutocompleteSelect
            id="agenda-create-pet"
            label="Pet"
            value={petId}
            selectedLabel={petLabel}
            onSelectedLabelChange={setPetLabel}
            onChange={setPetId}
            onSearch={loadPetOptions}
            placeholder={
              customerId ? "Digite o nome do pet" : "Selecione o tutor primeiro"
            }
            minSearchLength={0}
            required
            disabled={!canReadPets || !customerId}
            noResultsText={
              customerId
                ? "Nenhum pet encontrado"
                : "Selecione o tutor para buscar pets"
            }
          />
          {moduleConfig.fixedType ? (
            <p className={`${styles.muted} ${styles.formFullWidth}`}>{moduleConfig.fixedTypeHint}</p>
          ) : (
            <Select
              id="agenda-create-type"
              label="Tipo"
              value={appointmentType}
              onChange={(event) => setAppointmentType(event.target.value as AppointmentType)}
              options={[
                { value: "consultation", label: "Consulta" },
                { value: "vaccine", label: "Vacina" },
                { value: "exam", label: "Exame" },
                { value: "surgery", label: "Cirurgia" },
                { value: "grooming", label: "Banho e Tosa" }
              ]}
            />
          )}
          {followUpOfAppointmentId ? (
            <div className={`${styles.infoPanel} ${styles.formFullWidth}`}>
              <strong>Retorno vinculado</strong>
              <p>Este novo agendamento será registrado como retorno de um atendimento anterior.</p>
            </div>
          ) : null}
          <div className={`${styles.billingPanel} ${styles.formFullWidth}`}>
            <div className={styles.billingPanelHeader}>
              <strong>Cobrança e vínculo</strong>
              <span>
                Escolha se este item gera lançamento financeiro automático, consome pacote ou fica
                apenas na agenda.
              </span>
            </div>
            <Select
              id="agenda-create-billing-mode"
              label={moduleVariant === "grooming" ? "Como lançar o banho e tosa" : "Como lançar"}
              value={billingMode}
              onChange={(event) => setBillingMode(event.target.value as AppointmentBillingMode)}
              options={
                moduleVariant === "grooming"
                  ? [
                      { value: "grooming", label: "Lançar no financeiro" },
                      { value: "package", label: "Consumir de pacote" }
                    ]
                  : [
                      { value: "none", label: "Sem cobrança automática" },
                      { value: "service", label: "Serviço avulso" },
                      { value: "package", label: "Consumir de pacote" }
                    ]
              }
            />
            {moduleVariant !== "grooming" && billingMode === "none" ? (
              <p className={styles.billingHint}>
                Este item ficará apenas na agenda. Nenhum lançamento financeiro será criado ao
                concluir.
              </p>
            ) : null}
            {moduleVariant === "grooming" && billingMode === "grooming" ? (
              <p className={styles.billingHint}>
                Ao concluir, o sistema gera automaticamente um lançamento financeiro com o total do
                banho e tosa.
              </p>
            ) : null}
            {billingMode === "service" ? (
              <div className={styles.billingFields}>
                <AutocompleteSelect
                  id="agenda-create-service"
                  label="Serviço do catálogo"
                  value={serviceCatalogItemId}
                  selectedLabel={serviceCatalogItemLabel}
                  onSelectedLabelChange={setServiceCatalogItemLabel}
                  onChange={(nextValue) => {
                    setServiceCatalogItemId(nextValue);
                    setServiceUnitPrice("");
                  }}
                  onSearch={loadServiceOptions}
                  placeholder="Digite para buscar o serviço"
                  minSearchLength={0}
                  noResultsText="Nenhum serviço encontrado"
                  required
                />
                <Input
                  id="agenda-create-service-price"
                  label="Preço do serviço (R$)"
                  value={serviceUnitPrice}
                  onChange={(event) => setServiceUnitPrice(event.target.value)}
                  placeholder="0,00"
                  required
                />
              </div>
            ) : null}
            {billingMode === "package" ? (
              <>
                {!supportsPackageBilling ? (
                  <p className={styles.billingHint}>
                    Selecione tutor e pet para consultar os pacotes disponíveis para consumo.
                  </p>
                ) : loadingPackageBalances ? (
                  <p className={styles.billingHint}>Carregando saldo de pacotes...</p>
                ) : groupedPackageBalances.length === 0 ? (
                  <p className={styles.billingHint}>
                    Este pet não possui pacote ativo com saldo disponível para consumo.
                  </p>
                ) : (
                  <>
                    <div className={styles.billingFields}>
                      <Select
                        id="agenda-create-package"
                        label="Pacote ativo"
                        value={selectedCustomerPackageId}
                        onChange={(event) => {
                          setSelectedCustomerPackageId(event.target.value);
                          setPackageUsageSelections([createEmptyPackageUsageSelection()]);
                        }}
                        options={[
                          { value: "", label: "Selecione o pacote" },
                          ...groupedPackageBalances.map((group) => ({
                            value: group.customerPackageId,
                            label: group.petName
                              ? `${packageDisplayName(group)} • ${group.petName}`
                              : packageDisplayName(group)
                          }))
                        ]}
                      />
                    </div>
                    {selectedPackageBalance ? (
                      <div className={styles.packageUsageList}>
                        {packageUsageSelections.map((selection, index) => (
                          <div key={selection.id} className={styles.packageUsageRow}>
                            <Select
                              id={`agenda-create-package-item-${selection.id}`}
                              label={index === 0 ? "Itens consumidos" : "Outro item do pacote"}
                              value={selection.packageItemId}
                              onChange={(event) =>
                                updatePackageUsageSelection(
                                  selection.id,
                                  "packageItemId",
                                  event.target.value
                                )
                              }
                              options={[
                                { value: "", label: "Selecione o item do pacote" },
                                ...selectedPackageBalance.items
                                  .filter(
                                    (item) =>
                                      item.packageItemId === selection.packageItemId ||
                                      !selectedPackageUsageIds.includes(item.packageItemId)
                                  )
                                  .map((item) => ({
                                    value: item.packageItemId,
                                    label: formatPackageItemBalanceLabel(item)
                                  }))
                              ]}
                            />
                            <Input
                              id={`agenda-create-package-usage-${selection.id}`}
                              label={index === 0 ? "Quantidade a consumir" : "Quantidade"}
                              value={selection.quantity}
                              onChange={(event) =>
                                updatePackageUsageSelection(
                                  selection.id,
                                  "quantity",
                                  event.target.value
                                )
                              }
                              placeholder="1"
                            />
                            <div className={styles.packageUsageActions}>
                              {packageUsageSelections.length > 1 ? (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => removePackageUsageSelection(selection.id)}
                                >
                                  Remover item
                                </Button>
                              ) : null}
                              {index === packageUsageSelections.length - 1 ? (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={addPackageUsageSelection}
                                >
                                  Adicionar item
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </>
                )}
                {selectedPackageBalance ? (
                  <div className={styles.packageSummary}>
                    <strong>{packageDisplayName(selectedPackageBalance)}</strong>
                    <span>{formatPackageBalanceSummary(selectedPackageBalance)}</span>
                  </div>
                ) : null}
                {selectedPackageUsageItems.length > 0 ? (
                  <div className={styles.packageSummary}>
                    <strong>Consumo deste atendimento</strong>
                    <span>{formatPackageUsageSummary(selectedPackageUsageItems)}</span>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
          {moduleVariant === "grooming" && billingMode !== "package" ? (
            <div className={`${styles.groomingPanel} ${styles.formFullWidth}`}>
              <div className={styles.groomingPanelHeader}>
                <strong>Serviço</strong>
                <span>Escolha a composição e preencha apenas os campos que estiverem ativos.</span>
              </div>
              <div className={styles.groomingModeGrid} role="radiogroup" aria-label="Composição do banho e tosa">{GROOMING_MODE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={cn(
                      styles.groomingModeButton,
                      groomingMode === option.value ? styles.groomingModeButtonActive : undefined
                    )}
                    onClick={() => setGroomingMode(option.value)}
                    role="radio"
                    aria-checked={groomingMode === option.value}
                  >
                    <strong>{option.label}</strong>
                    <span>{option.description}</span>
                  </button>
                ))}
              </div>
              <div className={styles.groomingServiceGrid}>
                {needsBathService ? (
                  <section className={styles.groomingServiceCard}>
                    <div className={styles.groomingServiceCardHeader}>
                      <div>
                        <strong>Banho</strong>
                        <span>Selecione o serviço de banho e ajuste o valor se precisar.</span>
                      </div>
                      <span className={styles.groomingServiceBadge}>Ativo</span>
                    </div>
                    <AutocompleteSelect
                      id="grooming-bath-service"
                      label="Serviço de banho"
                      value={bathServiceId}
                      selectedLabel={bathServiceLabel}
                      onSelectedLabelChange={setBathServiceLabel}
                      onChange={(nextValue) => {
                        setBathServiceId(nextValue);
                        setBathServicePrice("");
                      }}
                      onSearch={loadBathServiceOptions}
                      placeholder="Digite para buscar o serviço de banho"
                      minSearchLength={0}
                      required
                      noResultsText="Nenhum serviço encontrado"
                    />
                    <Input
                      id="grooming-bath-price"
                      label="Preço do banho (R$)"
                      value={bathServicePrice}
                      onChange={(event) => setBathServicePrice(event.target.value)}
                      placeholder="0,00"
                      required
                    />
                  </section>
                ) : null}
                {needsTrimService ? (
                  <section className={styles.groomingServiceCard}>
                    <div className={styles.groomingServiceCardHeader}>
                      <div>
                        <strong>Tosa</strong>
                        <span>Selecione o serviço de tosa e ajuste o valor se precisar.</span>
                      </div>
                      <span className={styles.groomingServiceBadge}>Ativo</span>
                    </div>
                    <AutocompleteSelect
                      id="grooming-trim-service"
                      label="Serviço de tosa"
                      value={trimServiceId}
                      selectedLabel={trimServiceLabel}
                      onSelectedLabelChange={setTrimServiceLabel}
                      onChange={(nextValue) => {
                        setTrimServiceId(nextValue);
                        setTrimServicePrice("");
                      }}
                      onSearch={loadTrimServiceOptions}
                      placeholder="Digite para buscar o serviço de tosa"
                      minSearchLength={0}
                      required
                      noResultsText="Nenhum serviço encontrado"
                    />
                    <Input
                      id="grooming-trim-price"
                      label="Preço da tosa (R$)"
                      value={trimServicePrice}
                      onChange={(event) => setTrimServicePrice(event.target.value)}
                      placeholder="0,00"
                      required
                    />
                  </section>
                ) : null}
                <aside className={styles.groomingSummaryCard}>
                  <div className={styles.groomingSummaryTop}>
                    <span className={styles.groomingSummaryLabel}>Resumo</span>
                    <strong>{groomingMode ? groomingModeLabel(groomingMode) : "Sem composição definida"}</strong>
                  </div>
                  <div className={styles.groomingSummaryBox}>
                    {groomingMode ? (
                      <span className={styles.groomingTag}>{groomingModeLabel(groomingMode)}</span>
                    ) : null}
                    {groomingPreviewMeta?.selections.map((selection) => (
                      <span key={`preview-${selection.kind}`} className={styles.groomingTagMuted}>
                        {`${groomingServiceKindLabel(selection.kind)}: ${selection.label}`}
                      </span>
                    ))}
                    <span className={styles.groomingTotal}>
                      {formatCurrency(groomingPreviewMeta?.total ?? 0)}
                    </span>
                  </div>
                  <div className={styles.groomingSummaryList}>
                    {groomingPreviewMeta && groomingPreviewMeta.selections.length > 0 ? (
                      groomingPreviewMeta.selections.map((selection) => (
                        <div key={`summary-${selection.kind}`} className={styles.groomingSummaryRow}>
                          <span>{groomingServiceKindLabel(selection.kind)}</span>
                          <strong>{formatCurrency(selection.unitPrice)}</strong>
                        </div>
                      ))
                    ) : (
                      <p className={styles.muted}>Selecione um serviço para ver o total.</p>
                    )}
                  </div>
                </aside>
              </div>
            </div>
          ) : null}
          <AutocompleteSelect
            id="agenda-create-professional"
            label="Profissional"
            value={professionalId}
            selectedLabel={professionalLabel}
            onSelectedLabelChange={setProfessionalLabel}
            onChange={setProfessionalId}
            onSearch={loadProfessionalOptions}
            placeholder="Digite email, papel ou usuário"
            minSearchLength={0}
            disabled={!canWriteAgenda}
            noResultsText="Nenhum profissional ativo encontrado"
          />
          <Input id="agenda-create-start" type="datetime-local" label="Início" value={scheduledStart} onChange={(event) => setScheduledStart(event.target.value)} required />
          <Input id="agenda-create-end" type="datetime-local" label="Fim" value={scheduledEnd} onChange={(event) => setScheduledEnd(event.target.value)} required />
          <Textarea id="agenda-create-notes" label="Observações" value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} />
        </form>
      </Modal>

      <Modal
        open={Boolean(rescheduleAppointment)}
        title={moduleConfig.rescheduleTitle}
        mobilePresentation="full-screen"
        mobileFooterSticky
        onClose={() => setRescheduleId(null)}
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setRescheduleId(null)}>
              Fechar
            </Button>
            <Button type="submit" form="agenda-reschedule-form" disabled={!canWriteAgenda}>
              {moduleConfig.rescheduleSubmitLabel}
            </Button>
          </>
        }
      >
        <form id="agenda-reschedule-form" className={styles.formGrid} onSubmit={handleReschedule}>
          <Input id="agenda-reschedule-start" type="datetime-local" label="Novo início" value={rescheduleStart} onChange={(event) => setRescheduleStart(event.target.value)} required />
          <Input id="agenda-reschedule-end" type="datetime-local" label="Novo fim" value={rescheduleEnd} onChange={(event) => setRescheduleEnd(event.target.value)} required />
          <AutocompleteSelect
            id="agenda-reschedule-professional"
            label="Profissional"
            value={rescheduleProfessional}
            selectedLabel={rescheduleProfessionalLabel}
            onSelectedLabelChange={setRescheduleProfessionalLabel}
            onChange={setRescheduleProfessional}
            onSearch={loadProfessionalOptions}
            placeholder="Digite email, papel ou usuário"
            minSearchLength={0}
            disabled={!canWriteAgenda}
            noResultsText="Nenhum profissional ativo encontrado"
          />
          <p className={styles.muted}>
            {`Remarcar reabre o status para ${statusLabel("scheduled", moduleConfig.variant).toLowerCase()} se o registro estiver ${statusLabel("completed", moduleConfig.variant).toLowerCase()} ou cancelado.`}
          </p>
        </form>
      </Modal>

      <Modal
        open={Boolean(cancelAppointment)}
        title={moduleConfig.cancelTitle}
        mobilePresentation="full-screen"
        mobileFooterSticky
        onClose={() => setCancelId(null)}
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setCancelId(null)}>
              Voltar
            </Button>
            <Button type="submit" form="agenda-cancel-form" variant="danger" disabled={!canWriteAgenda}>
              Confirmar cancelamento
            </Button>
          </>
        }
      >
        <form id="agenda-cancel-form" className={styles.formGrid} onSubmit={handleCancel}>
          <Textarea
            id="agenda-cancel-reason"
            label="Motivo"
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            rows={3}
            required
          />
          <p className={styles.muted}>O motivo do cancelamento fica registrado no histórico.</p>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteAppointment)}
        title={moduleVariant === "grooming" ? "Apagar banho e tosa" : "Apagar agendamento"}
        mobilePresentation="sheet"
        onClose={() => setDeleteId(null)}
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setDeleteId(null)}>
              Voltar
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => void handleDeleteAppointment()}
              disabled={!canWriteAgenda || (deleteAppointment ? processingId === deleteAppointment.id : false)}
            >
              <Trash2 size={14} />{" "}
              {deleteAppointment && processingId === deleteAppointment.id ? "Apagando..." : "Apagar definitivamente"}
            </Button>
          </>
        }
      >
        {deleteAppointment ? (
          <div className={styles.deleteConfirm}>
            <p className={styles.deleteConfirmNotice}>
              Esta ação remove o registro definitivamente e não pode ser desfeita.
            </p>
            <div className={styles.deleteConfirmMeta}>
              <strong>{deleteAppointment.pets?.name ?? "Pet não informado"}</strong>
              <p>{deleteAppointment.customers?.full_name ?? "Tutor não informado"}</p>
              <p>
                {toDateTimeLabel(deleteAppointment.scheduled_start)} até{" "}
                {toTimeLabel(deleteAppointment.scheduled_end)}
              </p>
              <p>{typeLabel(deleteAppointment.appointment_type)}</p>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
