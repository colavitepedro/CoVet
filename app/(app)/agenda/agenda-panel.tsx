"use client";

import {
  CalendarClock,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  CircleX,
  Download,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Scissors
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
  Input,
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
  searchCatalogItemOptions,
  searchCustomerOptions,
  searchPetOptions,
  searchProfessionalOptions
} from "@/lib/fk-autocomplete";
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
import { exportTablePdf } from "@/lib/pdf-export";
import { buildCsvContent, buildIcsCalendar } from "@/lib/schedule-export";
import { isMissingColumnError } from "@/lib/supabase-errors";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./agenda.module.css";

type AppointmentStatus = "scheduled" | "in_progress" | "completed" | "cancelled";
type AppointmentType = "consultation" | "vaccine" | "exam" | "surgery" | "grooming";
type AgendaModuleVariant = "agenda" | "grooming";
type ViewMode = "board" | "list" | "timeline";
type DateFilter = "today" | "tomorrow" | "week" | "month" | "specific" | "all";
type SupabaseRelation<T> = T | T[] | null;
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
  searchIndex: string;
}

interface GroomingCatalogItem {
  id: string;
  name: string;
  sale_price: number | string | null;
  grooming_service_kind: GroomingCatalogKind | null;
}

const APPOINTMENT_SELECT_BASE =
  "id, customer_id, pet_id, professional_id, appointment_type, scheduled_start, scheduled_end, status, cancellation_reason, notes, created_at, customers(full_name), pets!appointments_pet_clinic_fk(name)";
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
      endDate && endDate > startDate
        ? endDate
        : new Date(startDate.getTime() + 30 * 60 * 1000)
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
  return `Prof. ${value.slice(0, 8)}`;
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
  initialEnd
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
  const groomingServiceCacheRef = useRef<Map<string, GroomingCatalogItem>>(new Map());
  const requestIdRef = useRef(0);
  const autoCreateSignatureRef = useRef<string | null>(null);
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [creatingQuoteId, setCreatingQuoteId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("board");
  const [appointmentsCollapsed, setAppointmentsCollapsed] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>(initialDate ? "specific" : "today");
  const [selectedDate, setSelectedDate] = useState(initialSelectedDate);
  const [queueFilter, setQueueFilter] = useState("all");
  const [professionalFilter, setProfessionalFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState(moduleConfig.fixedType ?? "all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [customerLabel, setCustomerLabel] = useState("");
  const [petId, setPetId] = useState("");
  const [petLabel, setPetLabel] = useState("");
  const [appointmentType, setAppointmentType] = useState<AppointmentType>(
    moduleConfig.fixedType ?? "consultation"
  );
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
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleStart, setRescheduleStart] = useState("");
  const [rescheduleEnd, setRescheduleEnd] = useState("");
  const [rescheduleProfessional, setRescheduleProfessional] = useState("");
  const [rescheduleProfessionalLabel, setRescheduleProfessionalLabel] = useState("");
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const deferredSearch = useDeferredValue(searchTerm);
  const effectiveTypeFilter = moduleConfig.fixedType ?? typeFilter;

  const loadData = useCallback(
    async (showRefresh: boolean) => {
      if (!supabase) return;
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;

      if (!showRefresh && cacheRef.current) {
        setAppointments(cacheRef.current);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (showRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMessage(null);

      let appointmentsPromise = supabase
        .from("appointments")
        .select(APPOINTMENT_SELECT_WITH_GROOMING)
        .eq("clinic_id", clinicId)
        .order("scheduled_start", { ascending: true })
        .limit(1200);

      if (moduleConfig.fixedType) {
        appointmentsPromise = appointmentsPromise.eq("appointment_type", moduleConfig.fixedType);
      }

      let appointmentsResult = await appointmentsPromise;

      if (isMissingColumnError(appointmentsResult.error, GROOMING_STRUCTURED_COLUMNS)) {
        let fallbackQuery = supabase
          .from("appointments")
          .select(APPOINTMENT_SELECT_BASE)
          .eq("clinic_id", clinicId)
          .order("scheduled_start", { ascending: true })
          .limit(1200);

        if (moduleConfig.fixedType) {
          fallbackQuery = fallbackQuery.eq("appointment_type", moduleConfig.fixedType);
        }

        appointmentsResult = await fallbackQuery;
      }

      if (requestId !== requestIdRef.current) {
        return;
      }

      if (appointmentsResult.error) {
        setErrorMessage(moduleConfig.loadErrorMessage);
      }

      const nextAppointments = (appointmentsResult.data ?? []) as AppointmentRow[];
      cacheRef.current = nextAppointments;
      setAppointments(nextAppointments);
      setLoading(false);
      setRefreshing(false);
    },
    [clinicId, moduleConfig.fixedType, moduleConfig.loadErrorMessage, supabase]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    cacheRef.current = null;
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

  const appointmentViewModels = useMemo(() => {
    return appointments.flatMap((appointment) => {
      const startDate = parseDate(appointment.scheduled_start);
      const endDate = parseDate(appointment.scheduled_end);
      if (!startDate || !endDate) return [];

      const customerName = firstRelationItem(appointment.customers)?.full_name ?? "Tutor não informado";
      const petName = firstRelationItem(appointment.pets)?.name ?? "Pet não informado";
      const queueName = queueLabel(appointment.appointment_type);
      const professionalName = shortProfessional(appointment.professional_id);
      const typeName = typeLabel(appointment.appointment_type);
        const parsedNotes =
          appointment.appointment_type === "grooming"
            ? parseGroomingRecord(appointment, appointment.notes)
            : { meta: null, freeformNotes: appointment.notes ?? "" };
      const groomingLines = groomingSummaryLines(parsedNotes.meta);
      const searchIndex = [
        customerName,
        petName,
        typeName,
        queueName,
        professionalName,
        parsedNotes.freeformNotes,
        groomingLines.join(" "),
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
          searchIndex
        } satisfies AppointmentViewModel
      ];
    });
  }, [appointments]);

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
    const groupedByQueueMap = new Map<string, AppointmentViewModel[]>();
    const timelineMap = new Map<string, { dateLabel: string; items: AppointmentViewModel[] }>();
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

      const queueItems = groupedByQueueMap.get(appointment.queueName) ?? [];
      queueItems.push(appointment);
      groupedByQueueMap.set(appointment.queueName, queueItems);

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

    const groupedByQueue = queueFilter === "all"
      ? Array.from(groupedByQueueMap.entries()).map(([queue, items]) => ({ queue, items }))
      : [{ queue: queueFilter, items: groupedByQueueMap.get(queueFilter) ?? [] }];

    if (groupedByQueue.length === 0) {
      groupedByQueue.push({
        queue: moduleConfig.fixedType ? queueLabel(moduleConfig.fixedType) : "Agenda geral",
        items: []
      });
    }

    const timelineGroups = Array.from(timelineMap.entries()).map(([dateKey, value]) => ({
      dateKey,
      dateLabel: value.dateLabel,
      items: value.items
    }));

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
    effectiveTypeFilter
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
  const hasActiveFilters =
    dateFilter !== "today" ||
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
  }, [moduleConfig.fixedType, selectedDate]);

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
      initialEnd: normalizeDateTimeInput(initialEnd)
    });

    if (autoCreateSignatureRef.current === signature) return;
    autoCreateSignatureRef.current = signature;

    openCreateModal({
      dateKey: normalizeDateInput(initialDate) ?? initialSelectedDate,
      startValue: initialStart,
      endValue: initialEnd
    });

    if (typeof window !== "undefined") {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete("novo");
      nextUrl.searchParams.delete("inicio");
      nextUrl.searchParams.delete("fim");
      window.history.replaceState({}, "", nextUrl.toString());
    }
  }, [initialDate, initialEnd, initialSelectedDate, initialStart, openCreateModal, openCreateOnLoad]);

  function clearFilters() {
    setSearchTerm("");
    setDateFilter("today");
    setSelectedDate(toDateKey(new Date()));
    setQueueFilter("all");
    setProfessionalFilter("all");
    setTypeFilter(moduleConfig.fixedType ?? "all");
    setStatusFilter("all");
  }

  function exportAgendaCsv() {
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

  function exportAgendaIcs() {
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

    const { error } = await supabase
      .from("appointments")
      .update({
        status: nextStatus,
        cancellation_reason: nextStatus === "cancelled" ? reason ?? null : null
      })
      .eq("clinic_id", clinicId)
      .eq("id", appointment.id);

    setProcessingId(null);

    if (error) {
      setErrorMessage(mapDbError(error.message, moduleConfig.updateErrorMessage));
      return;
    }

    setSuccessMessage(`Status atualizado para ${statusLabel(nextStatus, moduleConfig.variant)}.`);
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

    if (moduleVariant === "grooming") {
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
      moduleVariant === "grooming" ? buildStructuredGroomingPayload(groomingPreviewMeta) : null;

    let insertPayload: Record<string, unknown> = {
      clinic_id: clinicId,
      customer_id: customerId,
      pet_id: petId,
      professional_id: professionalId.trim() || null,
      appointment_type: appointmentType,
      scheduled_start: startDate.toISOString(),
      scheduled_end: endDate.toISOString(),
      notes: trimmedNotes || null,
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

  function openReschedule(appointment: AppointmentRow) {
    const start = parseDate(appointment.scheduled_start);
    const end = parseDate(appointment.scheduled_end);
    if (!start || !end) return;
    setRescheduleId(appointment.id);
    setRescheduleStart(toLocalDateTimeInput(start));
    setRescheduleEnd(toLocalDateTimeInput(end));
    setRescheduleProfessional(appointment.professional_id ?? "");
    setRescheduleProfessionalLabel(shortProfessional(appointment.professional_id));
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

    if (row.status === "scheduled") {
      return (
        <>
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

    return (
      <>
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
          <div className={styles.filtersGrid}>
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
          </div>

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
          {moduleVariant === "grooming" ? (
            <div className={`${styles.groomingPanel} ${styles.formFullWidth}`}>
              <div className={styles.groomingPanelHeader}>
                <strong>Precificação do serviço</strong>
                <span>
                  Escolha se o atendimento será Banho, Tosa ou Banho e Tosa. Os campos e os preços
                  aparecem só quando fizerem parte da composição selecionada.
                </span>
              </div>
              <div className={styles.groomingModeGrid} role="radiogroup" aria-label="Composição do banho e tosa">
                {GROOMING_MODE_OPTIONS.map((option) => (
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
                  <span className={styles.groomingSummaryLabel}>Resumo do atendimento</span>
                  <strong>{groomingMode ? groomingModeLabel(groomingMode) : "Escolha a composição"}</strong>
                  <p className={styles.groomingSummaryText}>
                    {groomingMode
                      ? "O total previsto usa apenas os serviços ativados acima e pode ser ajustado antes de salvar."
                      : "Selecione Banho, Tosa ou Banho e Tosa para liberar apenas os campos necessários."}
                  </p>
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
                      <p className={styles.muted}>Nenhum serviço definido ainda.</p>
                    )}
                  </div>
                  <p className={styles.groomingSummaryHint}>
                    Ao gerar orçamento, esses serviços entram como itens de serviço do catálogo.
                  </p>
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
    </div>
  );
}
