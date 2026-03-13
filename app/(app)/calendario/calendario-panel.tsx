"use client";

import { ChevronLeft, ChevronRight, Download, ExternalLink, Printer, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CollapsibleCardSection,
  Input,
  Modal,
  Select,
  Textarea
} from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./calendario.module.css";

type SupabaseRelation<T> = T | T[] | null;
type CalendarSource = "appointment" | "vaccine" | "exam" | "package";
type SourceFilter = "todos" | AppointmentType;
type AppointmentType = "consultation" | "vaccine" | "exam" | "surgery" | "grooming";
type AppointmentStatus = "scheduled" | "in_progress" | "completed" | "cancelled";
type VaccinationStatus = "scheduled" | "completed" | "overdue" | "cancelled";
type ExamStatus = "requested" | "collected" | "processing" | "completed" | "cancelled";

interface CalendarioPanelProps {
  clinicId: string;
  clinicName: string;
  canWriteAgenda: boolean;
  canReadAgenda: boolean;
  canReadVaccines: boolean;
  canReadExams: boolean;
  canReadPackages: boolean;
}

interface AppointmentRow {
  id: string;
  customer_id: string;
  pet_id: string | null;
  appointment_type: AppointmentType;
  status: AppointmentStatus;
  scheduled_start: string;
  scheduled_end: string;
  notes: string | null;
  cancellation_reason: string | null;
  financial_quote_id: string | null;
  follow_up_of_appointment_id: string | null;
  pets: SupabaseRelation<{ name: string }>;
  customers: SupabaseRelation<{ full_name: string }>;
}

interface VaccinationRow {
  id: string;
  vaccine_name: string;
  status: VaccinationStatus;
  application_date: string | null;
  next_due_date: string | null;
  pets: SupabaseRelation<{ name: string }>;
  customers: SupabaseRelation<{ full_name: string }>;
}

interface ExamRow {
  id: string;
  exam_name: string;
  status: ExamStatus;
  requested_date: string;
  collection_date: string | null;
  result_due_date: string | null;
  result_date: string | null;
  pets: SupabaseRelation<{ name: string }>;
  customers: SupabaseRelation<{ full_name: string }>;
}

interface CustomerPackageRow {
  id: string;
  status: string;
  start_date: string;
  expires_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  customers: SupabaseRelation<{ full_name: string }>;
  packages: SupabaseRelation<{ name: string }>;
}

interface CalendarEvent {
  id: string;
  recordId: string;
  source: CalendarSource;
  dateKey: string;
  date: Date;
  endDate?: Date | null;
  title: string;
  subtitle: string;
  statusLabel: string;
  sourceLabel: string;
  timeLabel: string;
  customerName?: string;
  customerId?: string;
  petName?: string;
  petId?: string | null;
  notes?: string | null;
  cancellationReason?: string | null;
  appointmentType?: AppointmentType;
  appointmentStatus?: AppointmentStatus;
  financialQuoteId?: string | null;
  followUpOfAppointmentId?: string | null;
}

interface DaySummary {
  total: number;
  consultation: number;
  vaccine: number;
  exam: number;
  surgery: number;
  grooming: number;
}

interface QueryRange {
  startDate: string;
  endDate: string;
  startIso: string;
  endIso: string;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
}

function addDays(base: Date, amount: number) {
  const next = new Date(base);
  next.setDate(next.getDate() + amount);
  return next;
}

function toDateOnly(date: Date) {
  return date.toISOString().slice(0, 10);
}

function toDateKey(date: Date) {
  return toDateOnly(date);
}

function fromDateOnly(value: string | null) {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

function parseDate(value: string | null) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function buildQueryRange(month: Date): QueryRange {
  const queryStart = addDays(startOfMonth(month), -14);
  const queryEnd = addDays(endOfMonth(month), 14);
  return {
    startDate: toDateOnly(queryStart),
    endDate: toDateOnly(queryEnd),
    startIso: queryStart.toISOString(),
    endIso: queryEnd.toISOString()
  };
}

function formatDateLabel(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(value);
}

function formatTimeLabel(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(value);
}

function formatLongDateLabel(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(value);
}

function monthFileLabel(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function monthScopedEvents(events: CalendarEvent[], month: Date) {
  const monthStart = startOfMonth(month);
  const nextMonthStart = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
  return events
    .filter((event) => event.date >= monthStart && event.date < nextMonthStart)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}

function toLocalDateTimeQuery(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  const hour = String(value.getHours()).padStart(2, "0");
  const minute = String(value.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:${minute}`;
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

function appointmentTypeLabel(type: AppointmentType) {
  if (type === "consultation") return "Consulta";
  if (type === "vaccine") return "Vacina";
  if (type === "exam") return "Exame";
  if (type === "surgery") return "Cirurgia";
  return "Banho e tosa";
}

function appointmentStatusLabel(status: AppointmentStatus) {
  if (status === "scheduled") return "Agendado";
  if (status === "in_progress") return "Em atendimento";
  if (status === "completed") return "Concluído";
  return "Cancelado";
}

function appointmentEventStatusLabel(type: AppointmentType, status: AppointmentStatus) {
  if (type === "grooming" && status === "in_progress") return "Em execução";
  if (type === "grooming" && status === "completed") return "Finalizado";
  return appointmentStatusLabel(status);
}

function vaccinationStatusLabel(status: VaccinationStatus) {
  if (status === "scheduled") return "Agendada";
  if (status === "completed") return "Aplicada";
  if (status === "overdue") return "Atrasada";
  return "Cancelada";
}

function examStatusLabel(status: ExamStatus) {
  if (status === "requested") return "Solicitado";
  if (status === "collected") return "Coletado";
  if (status === "processing") return "Em análise";
  if (status === "completed") return "Concluído";
  return "Cancelado";
}

function packageStatusLabel(status: string) {
  if (status === "active") return "Ativo";
  if (status === "paused") return "Pausado";
  if (status === "completed") return "Concluído";
  if (status === "cancelled") return "Cancelado";
  return status;
}

function sourceLabel(source: CalendarSource) {
  if (source === "appointment") return "Agenda";
  if (source === "vaccine") return "Vacinas";
  if (source === "exam") return "Exames";
  return "Pacotes";
}

function sourceOpenLabel(source: CalendarSource) {
  if (source === "appointment") return "Abrir agenda";
  if (source === "vaccine") return "Abrir vacinas";
  if (source === "exam") return "Abrir exames";
  return "Abrir clientes";
}

function sourceBadgeVariant(source: CalendarSource): "blue" | "green" | "orange" | "gray" {
  if (source === "appointment") return "blue";
  if (source === "vaccine") return "green";
  if (source === "exam") return "orange";
  return "gray";
}

function appointmentStatusVariant(
  status: AppointmentStatus
): "blue" | "orange" | "green" | "red" {
  if (status === "scheduled") return "blue";
  if (status === "in_progress") return "orange";
  if (status === "completed") return "green";
  return "red";
}

function appointmentStatusOptions() {
  return [
    { value: "scheduled", label: "Agendado" },
    { value: "in_progress", label: "Em atendimento" },
    { value: "completed", label: "Concluído" },
    { value: "cancelled", label: "Cancelado" }
  ];
}

function buildAppointmentEvent(row: AppointmentRow): CalendarEvent | null {
  if (row.status === "cancelled") return null;
  const start = parseDate(row.scheduled_start);
  if (!start) return null;

  const end = parseDate(row.scheduled_end);
  const pet = firstRelationItem(row.pets)?.name ?? "Pet";
  const tutor = firstRelationItem(row.customers)?.full_name ?? "Tutor";

  return {
    id: `appointment-${row.id}`,
    recordId: row.id,
    source: "appointment",
    dateKey: toDateKey(start),
    date: start,
    endDate: end ?? null,
    title: `${appointmentTypeLabel(row.appointment_type)} - ${pet}`,
    subtitle: `${tutor}${end ? ` | ${formatTimeLabel(start)} - ${formatTimeLabel(end)}` : ""}`,
    statusLabel: appointmentEventStatusLabel(row.appointment_type, row.status),
    sourceLabel: appointmentTypeLabel(row.appointment_type),
    timeLabel: formatTimeLabel(start),
    customerName: tutor,
    customerId: row.customer_id,
    petName: pet,
    petId: row.pet_id,
    notes: row.notes,
    cancellationReason: row.cancellation_reason,
    appointmentType: row.appointment_type,
    appointmentStatus: row.status,
    financialQuoteId: row.financial_quote_id,
    followUpOfAppointmentId: row.follow_up_of_appointment_id
  };
}

function buildVaccinationEvents(row: VaccinationRow) {
  const events: CalendarEvent[] = [];
  const pet = firstRelationItem(row.pets)?.name ?? "Pet";
  const tutor = firstRelationItem(row.customers)?.full_name ?? "Tutor";
  const subtitle = `${row.vaccine_name} | ${pet} | ${tutor}`;

  const applicationDate = fromDateOnly(row.application_date);
  if (applicationDate) {
    events.push({
      id: `vaccine-applied-${row.id}`,
      recordId: row.id,
      source: "vaccine",
      dateKey: toDateKey(applicationDate),
      date: applicationDate,
      endDate: null,
      title: "Aplicação de vacina",
      subtitle,
      statusLabel: vaccinationStatusLabel(row.status),
      sourceLabel: sourceLabel("vaccine"),
      timeLabel: "--:--",
      customerName: tutor,
      petName: pet
    });
  }

  const dueDate = fromDateOnly(row.next_due_date);
  if (dueDate) {
    events.push({
      id: `vaccine-due-${row.id}`,
      recordId: row.id,
      source: "vaccine",
      dateKey: toDateKey(dueDate),
      date: dueDate,
      endDate: null,
      title: "Próxima dose de vacina",
      subtitle,
      statusLabel: vaccinationStatusLabel(row.status),
      sourceLabel: sourceLabel("vaccine"),
      timeLabel: "--:--",
      customerName: tutor,
      petName: pet
    });
  }

  return events;
}

function buildExamEvents(row: ExamRow) {
  const events: CalendarEvent[] = [];
  const pet = firstRelationItem(row.pets)?.name ?? "Pet";
  const tutor = firstRelationItem(row.customers)?.full_name ?? "Tutor";
  const subtitle = `${row.exam_name} | ${pet} | ${tutor}`;

  const requested = fromDateOnly(row.requested_date);
  if (requested) {
    events.push({
      id: `exam-requested-${row.id}`,
      recordId: row.id,
      source: "exam",
      dateKey: toDateKey(requested),
      date: requested,
      endDate: null,
      title: "Exame solicitado",
      subtitle,
      statusLabel: examStatusLabel(row.status),
      sourceLabel: sourceLabel("exam"),
      timeLabel: "--:--",
      customerName: tutor,
      petName: pet
    });
  }

  const collection = fromDateOnly(row.collection_date);
  if (collection) {
    events.push({
      id: `exam-collected-${row.id}`,
      recordId: row.id,
      source: "exam",
      dateKey: toDateKey(collection),
      date: collection,
      endDate: null,
      title: "Coleta de exame",
      subtitle,
      statusLabel: examStatusLabel(row.status),
      sourceLabel: sourceLabel("exam"),
      timeLabel: "--:--",
      customerName: tutor,
      petName: pet
    });
  }

  const resultDue = fromDateOnly(row.result_due_date);
  if (resultDue) {
    events.push({
      id: `exam-due-${row.id}`,
      recordId: row.id,
      source: "exam",
      dateKey: toDateKey(resultDue),
      date: resultDue,
      endDate: null,
      title: "Previsão de resultado",
      subtitle,
      statusLabel: examStatusLabel(row.status),
      sourceLabel: sourceLabel("exam"),
      timeLabel: "--:--",
      customerName: tutor,
      petName: pet
    });
  }

  const resultDate = fromDateOnly(row.result_date);
  if (resultDate) {
    events.push({
      id: `exam-result-${row.id}`,
      recordId: row.id,
      source: "exam",
      dateKey: toDateKey(resultDate),
      date: resultDate,
      endDate: null,
      title: "Resultado liberado",
      subtitle,
      statusLabel: examStatusLabel(row.status),
      sourceLabel: sourceLabel("exam"),
      timeLabel: "--:--",
      customerName: tutor,
      petName: pet
    });
  }

  return events;
}

function buildPackageEvents(row: CustomerPackageRow) {
  const events: CalendarEvent[] = [];
  const tutor = firstRelationItem(row.customers)?.full_name ?? "Tutor";
  const packageName = firstRelationItem(row.packages)?.name ?? "Pacote";
  const subtitle = `${packageName} | ${tutor}`;
  const statusLabel = packageStatusLabel(row.status);

  const startDate = fromDateOnly(row.start_date);
  if (startDate) {
    events.push({
      id: `package-start-${row.id}`,
      recordId: row.id,
      source: "package",
      dateKey: toDateKey(startDate),
      date: startDate,
      endDate: null,
      title: "Pacote iniciado",
      subtitle,
      statusLabel,
      sourceLabel: sourceLabel("package"),
      timeLabel: "--:--",
      customerName: tutor
    });
  }

  const expiresAt = fromDateOnly(row.expires_at);
  if (expiresAt) {
    events.push({
      id: `package-expire-${row.id}`,
      recordId: row.id,
      source: "package",
      dateKey: toDateKey(expiresAt),
      date: expiresAt,
      endDate: null,
      title: "Pacote com expiração",
      subtitle,
      statusLabel,
      sourceLabel: sourceLabel("package"),
      timeLabel: "--:--",
      customerName: tutor
    });
  }

  const completedAt = parseDate(row.completed_at);
  if (completedAt) {
    events.push({
      id: `package-completed-${row.id}`,
      recordId: row.id,
      source: "package",
      dateKey: toDateKey(completedAt),
      date: completedAt,
      endDate: completedAt,
      title: "Pacote concluído",
      subtitle,
      statusLabel,
      sourceLabel: sourceLabel("package"),
      timeLabel: formatTimeLabel(completedAt),
      customerName: tutor
    });
  }

  const cancelledAt = parseDate(row.cancelled_at);
  if (cancelledAt) {
    events.push({
      id: `package-cancelled-${row.id}`,
      recordId: row.id,
      source: "package",
      dateKey: toDateKey(cancelledAt),
      date: cancelledAt,
      endDate: cancelledAt,
      title: "Pacote cancelado",
      subtitle,
      statusLabel,
      sourceLabel: sourceLabel("package"),
      timeLabel: formatTimeLabel(cancelledAt),
      customerName: tutor
    });
  }

  return events;
}

export function CalendarioPanel({
  clinicId,
  clinicName,
  canWriteAgenda,
  canReadAgenda
}: CalendarioPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("todos");
  const [selectedMonth, setSelectedMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDateKey, setSelectedDateKey] = useState(() => toDateKey(new Date()));
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [editingEvent, setEditingEvent] = useState(false);
  const [savingAppointment, setSavingAppointment] = useState(false);
  const [deletingAppointment, setDeletingAppointment] = useState(false);
  const [eventStartInput, setEventStartInput] = useState("");
  const [eventEndInput, setEventEndInput] = useState("");
  const [eventStatusInput, setEventStatusInput] = useState<AppointmentStatus>("scheduled");
  const [eventNotesInput, setEventNotesInput] = useState("");
  const [eventCancellationReason, setEventCancellationReason] = useState("");
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const cacheRef = useRef(new Map<string, CalendarEvent[]>());
  const requestIdRef = useRef(0);
  const deferredSearchTerm = useDeferredValue(searchTerm);

  const queryRange = useMemo(() => buildQueryRange(selectedMonth), [selectedMonth]);
  const queryKey = useMemo(
    () => `${clinicId}:${queryRange.startDate}:${queryRange.endDate}`,
    [clinicId, queryRange.endDate, queryRange.startDate]
  );

  const loadData = useCallback(
    async (showRefreshState: boolean, forceServer = false) => {
      if (!supabase) {
        setErrorMessage("Integração de dados indisponível no momento.");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;

      if (!forceServer) {
        const cached = cacheRef.current.get(queryKey);
        if (cached) {
          setEvents(cached);
          setLoading(false);
          setRefreshing(false);
          return;
        }
      }

      if (showRefreshState) setRefreshing(true);
      else setLoading(true);
      setErrorMessage(null);

      const appointmentsPromise = canReadAgenda
        ? supabase
            .from("appointments")
            .select(
              "id, customer_id, pet_id, appointment_type, status, scheduled_start, scheduled_end, notes, cancellation_reason, financial_quote_id, follow_up_of_appointment_id, pets!appointments_pet_clinic_fk(name), customers(full_name)"
            )
            .eq("clinic_id", clinicId)
            .neq("status", "cancelled")
            .gte("scheduled_start", queryRange.startIso)
            .lte("scheduled_start", queryRange.endIso)
            .order("scheduled_start", { ascending: true })
            .limit(1200)
        : Promise.resolve({ data: [] as never[], error: null });

      const appointmentsResult = await appointmentsPromise;

      if (requestId !== requestIdRef.current) {
        return;
      }

      if (appointmentsResult.error) {
        setErrorMessage("Não foi possível carregar os eventos do calendário.");
      }

      const mergedEvents: CalendarEvent[] = [];
      (appointmentsResult.data ?? []).forEach((row) => {
        const event = buildAppointmentEvent(row as AppointmentRow);
        if (event) mergedEvents.push(event);
      });

      mergedEvents.sort((a, b) => a.date.getTime() - b.date.getTime());
      cacheRef.current.set(queryKey, mergedEvents);
      setEvents(mergedEvents);
      setLoading(false);
      setRefreshing(false);
    },
    [
      canReadAgenda,
      clinicId,
      queryKey,
      queryRange.endIso,
      queryRange.startIso,
      supabase
    ]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    cacheRef.current.clear();
  }, [clinicId, canReadAgenda]);
  const filteredEvents = useMemo(() => {
    const normalizedTerm = deferredSearchTerm.trim().toLowerCase();
    return events.filter((event) => {
      if (
        sourceFilter !== "todos" &&
        (!event.appointmentType || event.appointmentType !== sourceFilter)
      ) {
        return false;
      }
      if (!normalizedTerm) return true;

      const haystack = [
        event.title,
        event.subtitle,
        event.sourceLabel,
        event.statusLabel,
        event.dateKey,
        event.appointmentType ? appointmentTypeLabel(event.appointmentType) : ""
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedTerm);
    });
  }, [deferredSearchTerm, events, sourceFilter]);

  const activeEvent = useMemo(
    () => filteredEvents.find((event) => event.id === selectedEventId) ?? null,
    [filteredEvents, selectedEventId]
  );

  useEffect(() => {
    if (!activeEvent) {
      setEditingEvent(false);
      setSavingAppointment(false);
      setEventStartInput("");
      setEventEndInput("");
      setEventStatusInput("scheduled");
      setEventNotesInput("");
      setEventCancellationReason("");
      return;
    }

    if (activeEvent.source !== "appointment" || !activeEvent.appointmentStatus) {
      setEditingEvent(false);
      setSavingAppointment(false);
      setEventStartInput("");
      setEventEndInput("");
      setEventStatusInput("scheduled");
      setEventNotesInput(activeEvent.notes ?? "");
      setEventCancellationReason(activeEvent.cancellationReason ?? "");
      return;
    }

    setSavingAppointment(false);
    setEventStartInput(toLocalDateTimeQuery(activeEvent.date));
    setEventEndInput(
      toLocalDateTimeQuery(activeEvent.endDate ?? new Date(activeEvent.date.getTime() + 30 * 60 * 1000))
    );
    setEventStatusInput(activeEvent.appointmentStatus);
    setEventNotesInput(activeEvent.notes ?? "");
    setEventCancellationReason(activeEvent.cancellationReason ?? "");
  }, [activeEvent]);

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("pt-BR", {
        month: "long",
        year: "numeric"
      }).format(selectedMonth),
    [selectedMonth]
  );

  const calendarDays = useMemo(() => {
    const first = startOfMonth(selectedMonth);
    const weekdayMondayStart = (first.getDay() + 6) % 7;
    const gridStart = addDays(first, -weekdayMondayStart);
    return Array.from({ length: 42 }, (_, index) => addDays(gridStart, index));
  }, [selectedMonth]);

  const calendarDerived = useMemo(() => {
    const eventsByDate = new Map<string, CalendarEvent[]>();
    const eventPreviewByDate = new Map<string, CalendarEvent[]>();
    const daySummaries = new Map<string, DaySummary>();
    const sourceTotals = {
      total: 0,
      consultation: 0,
      vaccine: 0,
      exam: 0,
      surgery: 0,
      grooming: 0
    };
    const monthStart = startOfMonth(selectedMonth);
    const nextMonthStart = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
    const now = new Date();
    const sevenDays = addDays(now, 7);
    let monthTotal = 0;
    let upcoming = 0;

    for (const event of filteredEvents) {
      const grouped = eventsByDate.get(event.dateKey) ?? [];
      grouped.push(event);
      eventsByDate.set(event.dateKey, grouped);

      const summary = daySummaries.get(event.dateKey) ?? {
        total: 0,
        consultation: 0,
        vaccine: 0,
        exam: 0,
        surgery: 0,
        grooming: 0
      };
      summary.total += 1;
      if (event.appointmentType) {
        summary[event.appointmentType] += 1;
      }
      daySummaries.set(event.dateKey, summary);

      sourceTotals.total += 1;
      if (event.appointmentType) {
        sourceTotals[event.appointmentType] += 1;
      }

      if (event.date >= monthStart && event.date < nextMonthStart) {
        monthTotal += 1;
      }
      if (event.date >= now && event.date < sevenDays) {
        upcoming += 1;
      }
    }

    for (const [key, items] of eventsByDate.entries()) {
      const sorted = [...items].sort((a, b) => a.date.getTime() - b.date.getTime());
      eventsByDate.set(key, sorted);
      eventPreviewByDate.set(key, sorted.slice(0, 2));
    }

    const selectedDateEvents = [...(eventsByDate.get(selectedDateKey) ?? [])];
    const selectedDateSummary =
      daySummaries.get(selectedDateKey) ?? {
        total: 0,
        consultation: 0,
        vaccine: 0,
        exam: 0,
        surgery: 0,
        grooming: 0
      };
    const scopedMonthEvents = monthScopedEvents(filteredEvents, selectedMonth);

    return {
      eventsByDate,
      eventPreviewByDate,
      daySummaries,
      sourceTotals,
      selectedDateEvents,
      selectedDateSummary,
      scopedMonthEvents,
      kpis: {
        total: filteredEvents.length,
        monthTotal,
        selectedDayTotal: selectedDateEvents.length,
        upcoming
      }
    };
  }, [filteredEvents, selectedDateKey, selectedMonth]);

  const {
    eventsByDate,
    eventPreviewByDate,
    daySummaries,
    sourceTotals,
    selectedDateEvents,
    selectedDateSummary,
    scopedMonthEvents,
    kpis
  } = calendarDerived;

  function goToPreviousMonth() {
    const next = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() - 1, 1);
    setSelectedMonth(next);
    setSelectedDateKey(toDateKey(next));
  }

  function goToNextMonth() {
    const next = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 1);
    setSelectedMonth(next);
    setSelectedDateKey(toDateKey(next));
  }

  function goToToday() {
    const today = new Date();
    setSelectedMonth(startOfMonth(today));
    setSelectedDateKey(toDateKey(today));
  }

  function openEventDetail(event: CalendarEvent) {
    setSelectedDateKey(event.dateKey);
    setSelectedEventId(event.id);
    setEditingEvent(false);
  }

  function closeEventDetail() {
    setSelectedEventId(null);
    setEditingEvent(false);
    setSavingAppointment(false);
    setDeletingAppointment(false);
  }

  function openAgendaForDay(dayKey: string) {
    if (typeof window === "undefined") return;
    const queryDate = encodeURIComponent(dayKey);
    window.location.href = `/agenda?data=${queryDate}`;
  }

  function openFinancialQuote(quoteId: string) {
    if (typeof window === "undefined") return;
    window.location.href = `/orcamentos?quoteId=${encodeURIComponent(quoteId)}&mode=view`;
  }

  function openFollowUpDraft(event: CalendarEvent) {
    if (typeof window === "undefined" || event.source !== "appointment") return;
    if (!event.customerId) return;

    const params = new URLSearchParams({
      novo: "1",
      customerId: event.customerId,
      customerLabel: event.customerName ?? "",
      type: "consultation",
      followUpOf: event.recordId
    });

    if (event.petId) {
      params.set("petId", event.petId);
      params.set("petLabel", event.petName ?? "");
    }

    window.location.href = `/agenda?${params.toString()}`;
  }

  function openSourceModule(event: CalendarEvent) {
    if (typeof window === "undefined") return;

    if (event.source === "appointment") {
      const params = new URLSearchParams({
        data: event.dateKey
      });
      const path = event.appointmentType === "grooming" ? "/banho-e-tosa" : "/agenda";
      window.location.href = `${path}?${params.toString()}`;
      return;
    }

    if (event.source === "vaccine") {
      window.location.href = "/vacinas";
      return;
    }

    if (event.source === "exam") {
      window.location.href = "/exames";
      return;
    }

    window.location.href = "/clientes";
  }

  function openCreateForDay(dayKey: string) {
    if (typeof window === "undefined" || !canWriteAgenda) return;

    const day = fromDateOnly(dayKey) ?? new Date();
    const start = new Date(day);
    start.setHours(9, 0, 0, 0);

    if (dayKey === todayKey) {
      const now = new Date();
      const roundedNow = new Date(now);
      roundedNow.setMinutes(Math.ceil(now.getMinutes() / 30) * 30, 0, 0);
      if (roundedNow.getTime() > start.getTime()) {
        start.setTime(roundedNow.getTime());
      }
    }

    const end = new Date(start.getTime() + 30 * 60 * 1000);
    const params = new URLSearchParams({
      data: dayKey,
      novo: "1",
      inicio: toLocalDateTimeQuery(start),
      fim: toLocalDateTimeQuery(end)
    });

    window.location.href = `/agenda?${params.toString()}`;
  }

  async function handleSaveAppointmentDetails() {
    if (!supabase || !canWriteAgenda || !activeEvent || activeEvent.source !== "appointment") {
      return;
    }

    const start = parseDate(eventStartInput);
    const end = parseDate(eventEndInput);

    if (!start || !end || end <= start) {
      setErrorMessage("Defina um intervalo válido para o agendamento.");
      return;
    }

    if (eventStatusInput === "cancelled" && eventCancellationReason.trim().length < 3) {
      setErrorMessage("Informe um motivo de cancelamento com pelo menos 3 caracteres.");
      return;
    }

    setSavingAppointment(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    const cancellationReason =
      eventStatusInput === "cancelled" ? eventCancellationReason.trim() || null : null;

    const { error: updateError } = await supabase
      .from("appointments")
      .update({
        scheduled_start: start.toISOString(),
        scheduled_end: end.toISOString(),
        notes: eventNotesInput.trim() || null,
        cancellation_reason: cancellationReason
      })
      .eq("clinic_id", clinicId)
      .eq("id", activeEvent.recordId);

    if (updateError) {
      setSavingAppointment(false);
      setErrorMessage("Não foi possível atualizar o agendamento do calendário.");
      return;
    }

    if (eventStatusInput !== activeEvent.appointmentStatus) {
      const { error: statusError } = await supabase.rpc("set_appointment_workflow_status", {
        p_appointment_id: activeEvent.recordId,
        p_next_status: eventStatusInput,
        p_cancellation_reason: cancellationReason
      });

      if (statusError) {
        setSavingAppointment(false);
        setErrorMessage(statusError.message || "Não foi possível atualizar o status deste evento.");
        return;
      }
    }

    cacheRef.current.clear();
    setSavingAppointment(false);
    setEditingEvent(false);
    setSuccessMessage("Agendamento atualizado com sucesso.");
    if (eventStatusInput === "cancelled") {
      closeEventDetail();
    }
    await loadData(true, true);
  }

  async function handleDeleteAppointment() {
    if (!supabase || !canWriteAgenda || !activeEvent || activeEvent.source !== "appointment") {
      return;
    }

    const confirmed = window.confirm(
      "Excluir este agendamento? Esta acao remove o registro definitivamente."
    );

    if (!confirmed) {
      return;
    }

    setDeletingAppointment(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { error } = await supabase
      .from("appointments")
      .delete()
      .eq("clinic_id", clinicId)
      .eq("id", activeEvent.recordId);

    setDeletingAppointment(false);

    if (error) {
      setErrorMessage(error.message || "Nao foi possivel excluir o agendamento.");
      return;
    }

    cacheRef.current.clear();
    closeEventDetail();
    setSuccessMessage("Agendamento excluido com sucesso.");
    await loadData(true, true);
  }

  function buildEventRows(sourceEvents: CalendarEvent[]) {
    return sourceEvents.map((event) => [
      formatDateLabel(event.date),
      event.timeLabel,
      event.appointmentType ? appointmentTypeLabel(event.appointmentType) : event.sourceLabel,
      event.title,
      event.subtitle,
      event.statusLabel
    ]);
  }

  async function buildEventIcs(sourceEvents: CalendarEvent[], calendarName: string) {
    const { buildIcsCalendar } = await import("@/lib/schedule-export");

    return buildIcsCalendar(
      sourceEvents.map((event) => ({
        uid: event.id,
        title: event.title,
        start: event.date,
        end: event.endDate ?? undefined,
        description: `${event.subtitle}
Status: ${event.statusLabel}`,
        categories: [event.sourceLabel],
        status: event.statusLabel.toLowerCase().includes("cancel") ? "cancelled" : "confirmed",
        allDay: event.timeLabel === "--:--"
      })),
      { calendarName }
    );
  }

  async function exportEventTablePdf(
    filename: string,
    title: string,
    subtitle: string,
    sourceEvents: CalendarEvent[],
    emptyMessage: string
  ) {
    setErrorMessage(null);

    try {
      const { exportTablePdf } = await import("@/lib/pdf-export");
      await exportTablePdf({
        filename,
        title,
        subtitle,
        headers: ["Data", "Hora", "Tipo", "Título", "Detalhes", "Status"],
        rows: buildEventRows(sourceEvents),
        emptyMessage,
        orientation: "landscape"
      });
    } catch (error) {
      console.error(error);
      setErrorMessage("Não foi possível gerar o PDF do calendário.");
    }
  }

  async function exportMonthToCsv() {
    setErrorMessage(null);
    const { buildCsvContent } = await import("@/lib/schedule-export");
    const csv = buildCsvContent(
      ["Data", "Hora", "Tipo", "Título", "Detalhes", "Status"],
      buildEventRows(scopedMonthEvents)
    );

    downloadTextFile(
      `calendario-${monthFileLabel(selectedMonth)}.csv`,
      csv,
      "text/csv;charset=utf-8;"
    );
  }

  async function exportMonthToIcs() {
    setErrorMessage(null);
    const ics = buildEventIcs(scopedMonthEvents, `Calendário CoVet - ${clinicName}`);

    const resolvedIcs = await ics;

    downloadTextFile(
      `calendario-${monthFileLabel(selectedMonth)}.ics`,
      resolvedIcs,
      "text/calendar;charset=utf-8;"
    );
  }

  async function exportMonthToPdf() {
    const generatedAt = new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short"
    }).format(new Date());

    await exportEventTablePdf(
      `calendario-${monthFileLabel(selectedMonth)}.pdf`,
      `Calendário mensal - ${monthLabel}`,
      `Gerado em ${generatedAt} • Eventos: ${scopedMonthEvents.length}`,
      scopedMonthEvents,
      "Sem eventos para exportar neste mês/filtro."
    );
  }

  async function exportSelectedDateToCsv() {
    setErrorMessage(null);
    const { buildCsvContent } = await import("@/lib/schedule-export");
    const csv = buildCsvContent(
      ["Data", "Hora", "Tipo", "Título", "Detalhes", "Status"],
      buildEventRows(selectedDateEvents)
    );

    downloadTextFile(
      `calendario-dia-${selectedDateKey}.csv`,
      csv,
      "text/csv;charset=utf-8;"
    );
  }

  async function exportSelectedDateToIcs() {
    setErrorMessage(null);
    const ics = buildEventIcs(
      selectedDateEvents,
      `Calendário CoVet - ${selectedDateKey}`
    );

    const resolvedIcs = await ics;

    downloadTextFile(
      `calendario-dia-${selectedDateKey}.ics`,
      resolvedIcs,
      "text/calendar;charset=utf-8;"
    );
  }

  async function exportSelectedDateToPdf() {
    const generatedAt = new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short"
    }).format(new Date());

    await exportEventTablePdf(
      `calendario-dia-${selectedDateKey}.pdf`,
      `Agenda de ${selectedDateLabel}`,
      `Gerado em ${generatedAt} • Eventos: ${selectedDateEvents.length}`,
      selectedDateEvents,
      "Não há eventos para o dia selecionado."
    );
  }

  function clearFilters() {
    setSearchTerm("");
    setSourceFilter("todos");
  }

  const todayLabel = useMemo(() => formatLongDateLabel(new Date()), []);
  const selectedDateLabel = formatDateLabel(fromDateOnly(selectedDateKey) ?? new Date());
  const exportLabel = monthFileLabel(selectedMonth);
  const hasActiveFilters = sourceFilter !== "todos" || searchTerm.trim().length > 0;
  const canEditActiveAppointment =
    Boolean(activeEvent) && activeEvent?.source === "appointment" && canWriteAgenda;

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Operação", "Calendário"]}
        title="Agenda Mensal"
        description={`${todayLabel} • ${clinicName}`}
        actions={
          <Button
            type="button"
            variant="secondary"
            onClick={() => void loadData(true, true)}
            disabled={loading || refreshing}
          >
            <RefreshCw size={15} className={refreshing ? styles.spin : undefined} /> Atualizar
          </Button>
        }
      />

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      {successMessage ? <p className={styles.success}>{successMessage}</p> : null}

      <section className={styles.kpiGrid}>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Eventos filtrados</p>
          <p className={styles.kpiValue}>{kpis.total}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>No mês atual</p>
          <p className={styles.kpiValue}>{kpis.monthTotal}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>No dia selecionado</p>
          <p className={styles.kpiValue}>{kpis.selectedDayTotal}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Próximos 7 dias</p>
          <p className={styles.kpiValue}>{kpis.upcoming}</p>
        </article>
      </section>

      <CollapsibleCardSection
        className={styles.monthCard}
          title="Agenda mensal"
          description={`Exportação ${exportLabel} • Eventos no filtro: ${kpis.total}`}
          storageKey="calendario.mensal"
          actions={
            hasActiveFilters ? (
              <Button type="button" variant="secondary" size="sm" className={styles.pillButton} onClick={clearFilters}>
                Limpar filtros
              </Button>
            ) : undefined
          }
      >
          <div className={styles.monthActionRow}>
            <div className={styles.exportGroup}>
              <Button type="button" variant="secondary" size="sm" className={styles.pillButton} onClick={exportMonthToPdf}>
                <Printer size={14} /> PDF
              </Button>
              <Button type="button" variant="secondary" size="sm" className={styles.pillButton} onClick={exportMonthToCsv}>
                <Download size={14} /> CSV
              </Button>
              <Button type="button" variant="secondary" size="sm" className={styles.pillButton} onClick={exportMonthToIcs}>
                <Download size={14} /> ICS
              </Button>
              <span className={styles.exportStamp}>Exportação: {exportLabel}</span>
            </div>

            <div className={styles.monthControls}>
              <Button type="button" variant="secondary" size="sm" className={styles.pillButton} onClick={goToPreviousMonth}>
                <ChevronLeft size={14} /> Anterior
              </Button>
              <strong className={styles.monthLabel}>{monthLabel}</strong>
              <Button type="button" variant="secondary" size="sm" className={styles.pillButton} onClick={goToNextMonth}>
                Próximo <ChevronRight size={14} />
              </Button>
              <Button type="button" size="sm" className={styles.pillButton} onClick={goToToday}>
                Hoje
              </Button>
            </div>
          </div>

          <div className={styles.filtersGrid}>
            <Input
              id="calendar-search"
              label="Buscar evento"
              helpText="Pesquise por pet, tutor, tipo, status ou data."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Ex.: Bob, exame, 15/03"
            />
            <Select
              id="calendar-source"
              label="Tipo"
              helpText="Mostra apenas o tipo operacional desejado."
              value={sourceFilter}
              onChange={(event) => setSourceFilter(event.target.value as SourceFilter)}
              options={[
                { value: "todos", label: "Todos" },
                { value: "consultation", label: "Consulta" },
                { value: "vaccine", label: "Vacina" },
                { value: "exam", label: "Exame" },
                { value: "surgery", label: "Cirurgia" },
                { value: "grooming", label: "Banho e Tosa" }
              ]}
            />
          </div>

          <div className={styles.totalsRow}>
            <Badge variant="blue">Consultas: {sourceTotals.consultation}</Badge>
            <Badge variant="green">Vacinas: {sourceTotals.vaccine}</Badge>
            <Badge variant="orange">Exames: {sourceTotals.exam}</Badge>
            <Badge variant="gray">Cirurgias: {sourceTotals.surgery}</Badge>
            <Badge variant="blue">Banho e Tosa: {sourceTotals.grooming}</Badge>
          </div>

          <div className={styles.calendarGridWrap}>
            <div className={styles.weekHeader}>
              {["SEG", "TER", "QUA", "QUI", "SEX", "SAB", "DOM"].map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>

            <div className={styles.calendarGrid}>
              {calendarDays.map((day) => {
                const dayKey = toDateKey(day);
                const summary =
                  daySummaries.get(dayKey) ??
                  ({
                    total: 0,
                    consultation: 0,
                    vaccine: 0,
                    exam: 0,
                    surgery: 0,
                    grooming: 0
                  } as DaySummary);
                const isSelected = dayKey === selectedDateKey;
                const isCurrentMonth = day.getMonth() === selectedMonth.getMonth();
                const isToday = dayKey === todayKey;
                const previews = eventPreviewByDate.get(dayKey) ?? [];
                const hiddenCount = Math.max(summary.total - previews.length, 0);

                return (
                  <article
                    key={dayKey}
                    className={[
                      styles.dayCell,
                      isSelected ? styles.dayCellSelected : "",
                      !isCurrentMonth ? styles.dayCellMuted : "",
                      isToday ? styles.dayCellToday : ""
                    ].join(" ")}
                  >
                    <header className={styles.dayTop}>
                      <button
                        type="button"
                        className={styles.dayNumberButton}
                        onClick={() => setSelectedDateKey(dayKey)}
                      >
                        {day.getDate()}
                      </button>

                      <div className={styles.dayTopRight}>
                        <span className={styles.dayTotal}>{summary.total}</span>
                        <button
                          type="button"
                          className={styles.dayAddButton}
                          onClick={() => openCreateForDay(dayKey)}
                          aria-label={`Novo agendamento em ${dayKey}`}
                          disabled={!canWriteAgenda}
                          title={canWriteAgenda ? "Novo agendamento" : "Sem permissão para criar agendamento"}
                        >
                          +
                        </button>
                      </div>
                    </header>

                    <div className={styles.dayContent}>
                      {previews.length === 0 ? (
                        <span className={styles.dayEmptyText}>
                          {isCurrentMonth ? "Sem eventos" : "Fora do mês"}
                        </span>
                      ) : (
                        previews.map((preview) => (
                          <button
                            key={preview.id}
                            type="button"
                            className={`${styles.previewItem} ${styles[`preview${preview.source}`]}`}
                            onClick={() => openEventDetail(preview)}
                          >
                            <span className={styles.previewTime}>{preview.timeLabel}</span>
                            <span className={styles.previewTitle}>{preview.title}</span>
                            <span className={styles.previewTag}>{preview.sourceLabel}</span>
                          </button>
                        ))
                      )}
                      {hiddenCount > 0 ? <span className={styles.moreEvents}>+{hiddenCount} evento(s)</span> : null}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
      </CollapsibleCardSection>

      <CollapsibleCardSection
          title={`Agenda de ${selectedDateLabel}`}
          description="Eventos detalhados do dia selecionado."
          storageKey="calendario.dia"
          actions={
            <div className={styles.exportGroup}>
              <Button type="button" variant="secondary" size="sm" className={styles.pillButton} onClick={() => openAgendaForDay(selectedDateKey)}>
                <ExternalLink size={14} /> Abrir agenda
              </Button>
              <Button type="button" variant="secondary" size="sm" className={styles.pillButton} onClick={() => void exportSelectedDateToPdf()}>
                <Download size={14} /> PDF dia
              </Button>
              <Button type="button" variant="secondary" size="sm" className={styles.pillButton} onClick={exportSelectedDateToCsv}>
                <Download size={14} /> CSV dia
              </Button>
              <Button type="button" variant="secondary" size="sm" className={styles.pillButton} onClick={exportSelectedDateToIcs}>
                <Download size={14} /> ICS dia
              </Button>
            </div>
          }
      >
          <div className={styles.totalsRow}>
            <Badge variant="blue">Consultas: {selectedDateSummary.consultation}</Badge>
            <Badge variant="green">Vacinas: {selectedDateSummary.vaccine}</Badge>
            <Badge variant="orange">Exames: {selectedDateSummary.exam}</Badge>
            <Badge variant="gray">Cirurgias: {selectedDateSummary.surgery}</Badge>
            <Badge variant="blue">Banho e Tosa: {selectedDateSummary.grooming}</Badge>
          </div>

          <div className={styles.dayEvents}>
            {selectedDateEvents.length === 0 ? (
              <p className={styles.emptyText}>
                {loading ? "Carregando eventos..." : "Não há eventos para o dia selecionado."}
              </p>
            ) : (
              selectedDateEvents.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  className={`${styles.eventCard} ${styles.eventCardButton} ${styles[`event${event.source}`]}`}
                  onClick={() => openEventDetail(event)}
                >
                  <div className={styles.eventTop}>
                    <div>
                      <strong>{event.title}</strong>
                      <p>{event.subtitle}</p>
                    </div>
                    <Badge variant={sourceBadgeVariant(event.source)}>{event.sourceLabel}</Badge>
                  </div>
                  <div className={styles.eventMeta}>
                    <span>{event.timeLabel}</span>
                    <span>{event.statusLabel}</span>
                  </div>
                </button>
              ))
            )}
          </div>
      </CollapsibleCardSection>

      <Modal
        open={Boolean(activeEvent)}
        title={activeEvent ? activeEvent.title : "Detalhes do evento"}
        onClose={closeEventDetail}
        panelClassName={styles.detailModalPanel}
        bodyClassName={styles.detailModalBody}
        footer={
          activeEvent ? (
            <>
              <Button type="button" variant="secondary" onClick={closeEventDetail}>
                Fechar
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => openSourceModule(activeEvent)}
              >
                <ExternalLink size={14} /> {sourceOpenLabel(activeEvent.source)}
              </Button>
              {activeEvent.source === "appointment" && activeEvent.financialQuoteId ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => openFinancialQuote(activeEvent.financialQuoteId!)}
                >
                  Financeiro
                </Button>
              ) : null}
              {activeEvent.source === "appointment" &&
              activeEvent.appointmentType === "consultation" &&
              activeEvent.appointmentStatus === "completed" ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => openFollowUpDraft(activeEvent)}
                >
                  Marcar retorno
                </Button>
              ) : null}
              {canEditActiveAppointment ? (
                editingEvent ? (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setEditingEvent(false)}
                      disabled={savingAppointment || deletingAppointment}
                    >
                      Cancelar edição
                    </Button>
                    <Button
                      type="button"
                      onClick={() => void handleSaveAppointmentDetails()}
                      disabled={savingAppointment}
                    >
                      {savingAppointment ? "Salvando..." : "Salvar alterações"}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="danger"
                      onClick={() => void handleDeleteAppointment()}
                      disabled={deletingAppointment || savingAppointment}
                    >
                      <Trash2 size={14} /> {deletingAppointment ? "Excluindo..." : "Excluir"}
                    </Button>
                    <Button
                      type="button"
                      onClick={() => setEditingEvent(true)}
                      disabled={deletingAppointment}
                    >
                      Editar
                    </Button>
                  </>
                )
              ) : null}
            </>
          ) : undefined
        }
      >
        {activeEvent ? (
          <div className={styles.eventDetailStack}>
            <section className={styles.eventDetailHero}>
              <div className={styles.eventDetailHeroText}>
                <p className={styles.eventDetailEyebrow}>{activeEvent.sourceLabel}</p>
                <strong>{activeEvent.title}</strong>
                <span>{activeEvent.subtitle}</span>
              </div>
              <div className={styles.eventDetailHeroBadges}>
                <Badge variant={sourceBadgeVariant(activeEvent.source)}>{activeEvent.sourceLabel}</Badge>
                <Badge
                  variant={
                    activeEvent.source === "appointment" && activeEvent.appointmentStatus
                      ? appointmentStatusVariant(activeEvent.appointmentStatus)
                      : "gray"
                  }
                >
                  {activeEvent.statusLabel}
                </Badge>
              </div>
            </section>

            <section className={styles.eventDetailGrid}>
              <article className={styles.detailInfoCard}>
                <span>Data</span>
                <strong>{formatLongDateLabel(activeEvent.date)}</strong>
              </article>
              <article className={styles.detailInfoCard}>
                <span>Horário</span>
                <strong>
                  {activeEvent.endDate
                    ? `${formatTimeLabel(activeEvent.date)} - ${formatTimeLabel(activeEvent.endDate)}`
                    : activeEvent.timeLabel}
                </strong>
              </article>
              <article className={styles.detailInfoCard}>
                <span>Tutor</span>
                <strong>{activeEvent.customerName ?? "Não informado"}</strong>
              </article>
              <article className={styles.detailInfoCard}>
                <span>Pet</span>
                <strong>{activeEvent.petName ?? "Não informado"}</strong>
              </article>
              {activeEvent.appointmentType ? (
                <article className={styles.detailInfoCard}>
                  <span>Tipo</span>
                  <strong>{appointmentTypeLabel(activeEvent.appointmentType)}</strong>
                </article>
              ) : null}
            </section>

            {activeEvent.notes ? (
              <section className={styles.eventDetailSection}>
                <h4>Observações</h4>
                <p>{activeEvent.notes}</p>
              </section>
            ) : null}

            {activeEvent.cancellationReason ? (
              <section className={styles.eventDetailSection}>
                <h4>Motivo do cancelamento</h4>
                <p>{activeEvent.cancellationReason}</p>
              </section>
            ) : null}

            {canEditActiveAppointment ? (
              editingEvent ? (
                <section className={styles.eventDetailEditor}>
                  <div className={styles.eventDetailSectionHeader}>
                    <h4>
                      {`Editar ${activeEvent.appointmentType ? appointmentTypeLabel(activeEvent.appointmentType).toLowerCase() : "evento"}`}
                    </h4>
                    <p>
                      Ajuste data, horário, status e observações sem sair do calendário.
                    </p>
                  </div>
                  <div className={styles.eventEditorGrid}>
                    <Input
                      id="calendar-event-start"
                      type="datetime-local"
                      label="Início"
                      value={eventStartInput}
                      onChange={(event) => setEventStartInput(event.target.value)}
                      required
                    />
                    <Input
                      id="calendar-event-end"
                      type="datetime-local"
                      label="Fim"
                      value={eventEndInput}
                      onChange={(event) => setEventEndInput(event.target.value)}
                      required
                    />
                    <Select
                      id="calendar-event-status"
                      label="Status"
                      value={eventStatusInput}
                      onChange={(event) =>
                        setEventStatusInput(event.target.value as AppointmentStatus)
                      }
                      options={appointmentStatusOptions()}
                    />
                    <Textarea
                      id="calendar-event-notes"
                      label="Observações"
                      value={eventNotesInput}
                      onChange={(event) => setEventNotesInput(event.target.value)}
                      rows={4}
                    />
                    {eventStatusInput === "cancelled" ? (
                      <Textarea
                        id="calendar-event-cancel-reason"
                        label="Motivo do cancelamento"
                        value={eventCancellationReason}
                        onChange={(event) => setEventCancellationReason(event.target.value)}
                        rows={3}
                        required
                      />
                    ) : null}
                  </div>
                </section>
              ) : (
                <section className={styles.eventDetailSection}>
                  <h4>Edição rápida</h4>
                  <p>
                    Use editar para atualizar horários, status e observações deste item
                    operacional sem sair do calendário.
                  </p>
                </section>
              )
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
