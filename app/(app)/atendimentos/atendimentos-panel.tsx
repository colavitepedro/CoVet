"use client";

import {
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileText,
  LayoutGrid,
  List,
  Play,
  Plus,
  RefreshCw,
  Stethoscope,
  Trash2,
  XCircle
} from "lucide-react";
import { FormEvent, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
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
  EmptyState,
  Input,
  MobilePageActions,
  Modal,
  Select,
  Tabs,
  Textarea
} from "@/components/ui";
import {
  createClinicUserDirectoryMap,
  formatClinicUserName,
  listClinicUserDirectory,
  type ClinicUserDirectoryEntry
} from "@/lib/clinic-users";
import { searchCustomerOptions, searchPetOptions } from "@/lib/fk-autocomplete";
import { formatPackageConsumptionFeedback } from "@/lib/package-usage";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { useViewportMatch } from "@/lib/use-viewport-match";
import styles from "./atendimentos.module.css";

type AppointmentStatus = "scheduled" | "in_progress" | "completed" | "cancelled";
type AppointmentType = "consultation" | "vaccine" | "exam" | "surgery" | "grooming";
type ViewMode = "board" | "list";
type DetailTab = "workflow" | "clinical" | "routing" | "history";
type SupabaseRelation<T> = T | T[] | null;

interface AppointmentRow {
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
  customer_package_id: string | null;
  financial_quote_id: string | null;
  follow_up_of_appointment_id: string | null;
  created_at: string;
  customers: SupabaseRelation<{ full_name: string }>;
  pets: SupabaseRelation<{ name: string }>;
}

interface AppointmentStatusHistoryRow {
  id: string;
  appointment_id: string;
  from_status: AppointmentStatus | null;
  to_status: AppointmentStatus;
  reason: string | null;
  changed_by: string;
  changed_at: string;
}

interface ClinicalNoteRow {
  id: string;
  appointment_id: string;
  note_type: string;
  note: string;
  is_private: boolean;
  created_by: string;
  created_at: string;
}

interface AppointmentViewModel extends AppointmentRow {
  petName: string;
  customerName: string;
  typeName: string;
  displayNotes: string | null;
}

interface AtendimentosPanelProps {
  clinicId: string;
  clinicName: string;
  currentUserId: string;
  canWriteAgenda: boolean;
  canReadCustomers: boolean;
  canReadPets: boolean;
  initialAppointments: AppointmentRow[];
  initialErrorMessage?: string | null;
}

const APPOINTMENTS_SELECT =
  "id, customer_id, pet_id, professional_id, appointment_type, scheduled_start, scheduled_end, status, cancellation_reason, notes, customer_package_id, financial_quote_id, follow_up_of_appointment_id, created_at, customers(full_name), pets!appointments_pet_clinic_fk(name)";
const SUPABASE_CLIENT_ERROR =
  "Supabase não configurado no navegador. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.";

const DETAIL_TAB_OPTIONS = [
  { value: "workflow", label: "Execução" },
  { value: "clinical", label: "Prontuário" },
  { value: "routing", label: "Direcionar" },
  { value: "history", label: "Histórico" }
] as const;

const VIEW_MODE_OPTIONS = [
  { value: "board", label: "Quadro" },
  { value: "list", label: "Lista" }
] as const;

const APPOINTMENT_TYPE_OPTIONS = [
  { value: "consultation", label: "Consulta" },
  { value: "vaccine", label: "Vacina" },
  { value: "exam", label: "Exame" },
  { value: "surgery", label: "Cirurgia" },
  { value: "grooming", label: "Banho e tosa" }
] as const;

const FILTER_STATUS_OPTIONS = [
  { value: "todos", label: "Todos" },
  { value: "scheduled", label: "Agendado" },
  { value: "in_progress", label: "Em atendimento" },
  { value: "completed", label: "Concluído" },
  { value: "cancelled", label: "Cancelado" }
] as const;

const NOTE_TYPE_OPTIONS = [
  { value: "evolution", label: "Evolução" },
  { value: "anamnesis", label: "Anamnese" },
  { value: "diagnosis", label: "Diagnóstico" },
  { value: "prescription", label: "Prescrição" },
  { value: "guidance", label: "Orientação" }
] as const;

const STATUS_COLUMN_ORDER: AppointmentStatus[] = [
  "scheduled",
  "in_progress",
  "completed",
  "cancelled"
];

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value;
}

function typeLabel(type: AppointmentType) {
  if (type === "consultation") return "Consulta";
  if (type === "vaccine") return "Vacina";
  if (type === "exam") return "Exame";
  if (type === "surgery") return "Cirurgia";
  return "Banho e tosa";
}

function statusLabel(status: AppointmentStatus | null) {
  if (status === "scheduled") return "Agendado";
  if (status === "in_progress") return "Em atendimento";
  if (status === "completed") return "Concluído";
  if (status === "cancelled") return "Cancelado";
  return "-";
}

function clinicalNoteTypeLabel(type: string) {
  if (type === "anamnesis") return "Anamnese";
  if (type === "diagnosis") return "Diagnóstico";
  if (type === "prescription") return "Prescrição";
  if (type === "guidance") return "Orientação";
  return "Evolução";
}

function statusVariant(status: AppointmentStatus) {
  if (status === "scheduled") return "blue";
  if (status === "in_progress") return "orange";
  if (status === "completed") return "green";
  return "red";
}

function toDateTimeLabel(value: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(parsed);
}

function toTimeLabel(value: string | null) {
  if (!value) return "--:--";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "--:--";
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(parsed);
}

function toLocalDateTimeInput(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  const hour = String(value.getHours()).padStart(2, "0");
  const minute = String(value.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

function formatOperationalMessage(nextStatus: AppointmentStatus) {
  if (nextStatus === "in_progress") return "Atendimento iniciado com sucesso.";
  if (nextStatus === "completed") return "Atendimento concluído com sucesso.";
  if (nextStatus === "cancelled") return "Atendimento cancelado com sucesso.";
  return "Atendimento reaberto com sucesso.";
}

function statusColumnLabel(status: AppointmentStatus) {
  if (status === "scheduled") return "Na fila";
  if (status === "in_progress") return "Em andamento";
  if (status === "completed") return "Concluídos";
  return "Cancelados";
}

export function AtendimentosPanel({
  clinicId,
  clinicName,
  currentUserId,
  canWriteAgenda,
  canReadCustomers,
  canReadPets,
  initialAppointments,
  initialErrorMessage = null
}: AtendimentosPanelProps) {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [appointments, setAppointments] = useState<AppointmentRow[]>(initialAppointments);
  const [statusHistory, setStatusHistory] = useState<AppointmentStatusHistoryRow[]>([]);
  const [clinicalNotes, setClinicalNotes] = useState<ClinicalNoteRow[]>([]);
  const [clinicUsers, setClinicUsers] = useState<ClinicUserDirectoryEntry[]>([]);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [processingAppointmentId, setProcessingAppointmentId] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [notesLoading, setNotesLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialErrorMessage);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [typeFilter, setTypeFilter] = useState("todos");
  const [viewMode, setViewMode] = useState<ViewMode>("board");
  const [detailTab, setDetailTab] = useState<DetailTab>("workflow");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const isMobile = useViewportMatch(760);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [customerLabel, setCustomerLabel] = useState("");
  const [petId, setPetId] = useState("");
  const [petLabel, setPetLabel] = useState("");
  const [appointmentType, setAppointmentType] = useState<AppointmentType>("consultation");
  const [scheduledStart, setScheduledStart] = useState(() => {
    const now = new Date();
    now.setMinutes(Math.ceil(now.getMinutes() / 30) * 30, 0, 0);
    return toLocalDateTimeInput(now);
  });
  const [scheduledEnd, setScheduledEnd] = useState(() => {
    const next = new Date();
    next.setMinutes(Math.ceil(next.getMinutes() / 30) * 30 + 30, 0, 0);
    return toLocalDateTimeInput(next);
  });
  const [notes, setNotes] = useState("");

  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const [clinicalNoteType, setClinicalNoteType] = useState("evolution");
  const [clinicalNoteText, setClinicalNoteText] = useState("");

  const [deleteId, setDeleteId] = useState<string | null>(null);

  const deferredSearchTerm = useDeferredValue(searchTerm.trim().toLowerCase());

  const resetCreateForm = useCallback(() => {
    const startDate = new Date();
    startDate.setMinutes(Math.ceil(startDate.getMinutes() / 30) * 30, 0, 0);
    const endDate = new Date(startDate.getTime() + 30 * 60 * 1000);

    setCustomerId("");
    setCustomerLabel("");
    setPetId("");
    setPetLabel("");
    setAppointmentType("consultation");
    setScheduledStart(toLocalDateTimeInput(startDate));
    setScheduledEnd(toLocalDateTimeInput(endDate));
    setNotes("");
  }, []);

  const loadData = useCallback(
    async (showRefreshState: boolean, preferredAppointmentId?: string | null) => {
      if (showRefreshState) setRefreshing(true);
      else setLoading(true);

      setErrorMessage(null);

      if (!supabase) {
        setErrorMessage(SUPABASE_CLIENT_ERROR);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const appointmentsResult = await supabase
        .from("appointments")
        .select(APPOINTMENTS_SELECT)
        .eq("clinic_id", clinicId)
        .order("scheduled_start", { ascending: false })
        .limit(700);

      if (appointmentsResult.error) {
        setAppointments([]);
        setSelectedAppointmentId(null);
        setStatusHistory([]);
        setClinicalNotes([]);
        setErrorMessage("Não foi possível carregar os dados de atendimentos.");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const nextAppointments = (appointmentsResult.data ?? []) as AppointmentRow[];
      setAppointments(nextAppointments);
      setSelectedAppointmentId((currentValue) => {
        if (
          preferredAppointmentId &&
          nextAppointments.some((item) => item.id === preferredAppointmentId)
        ) {
          return preferredAppointmentId;
        }

        if (currentValue && nextAppointments.some((item) => item.id === currentValue)) {
          return currentValue;
        }

        return null;
      });

      setLoading(false);
      setRefreshing(false);
    },
    [clinicId, supabase]
  );

  const loadStatusHistory = useCallback(
    async (appointmentId: string | null) => {
      if (!appointmentId || !supabase) {
        setStatusHistory([]);
        return;
      }

      setHistoryLoading(true);
      const { data, error } = await supabase
        .from("appointment_status_history")
        .select("id, appointment_id, from_status, to_status, reason, changed_by, changed_at")
        .eq("clinic_id", clinicId)
        .eq("appointment_id", appointmentId)
        .order("changed_at", { ascending: false })
        .limit(80);

      if (error) {
        setStatusHistory([]);
      } else {
        setStatusHistory((data ?? []) as AppointmentStatusHistoryRow[]);
      }

      setHistoryLoading(false);
    },
    [clinicId, supabase]
  );

  const loadClinicalNotes = useCallback(
    async (appointmentId: string | null) => {
      if (!appointmentId || !supabase) {
        setClinicalNotes([]);
        return;
      }

      setNotesLoading(true);
      const { data, error } = await supabase
        .from("appointment_clinical_notes")
        .select("id, appointment_id, note_type, note, is_private, created_by, created_at")
        .eq("clinic_id", clinicId)
        .eq("appointment_id", appointmentId)
        .order("created_at", { ascending: false })
        .limit(120);

      if (error) {
        setClinicalNotes([]);
      } else {
        setClinicalNotes((data ?? []) as ClinicalNoteRow[]);
      }

      setNotesLoading(false);
    },
    [clinicId, supabase]
  );

  const loadCustomerOptions = useCallback(
    async (term: string) => {
      if (!canReadCustomers || !supabase) return [];
      return searchCustomerOptions(supabase, clinicId, term);
    },
    [canReadCustomers, clinicId, supabase]
  );

  const loadPetOptions = useCallback(
    async (term: string) => {
      if (!canReadPets || !customerId || !supabase) return [];
      return searchPetOptions(supabase, clinicId, term, { customerId });
    },
    [canReadPets, clinicId, customerId, supabase]
  );

  const loadClinicUsers = useCallback(async () => {
    if (!supabase) {
      setClinicUsers([]);
      return;
    }

    const users = await listClinicUserDirectory(supabase, clinicId);
    setClinicUsers(users);
  }, [clinicId, supabase]);

  useEffect(() => {
    if (initialErrorMessage) {
      void loadData(false);
    }
  }, [initialErrorMessage, loadData]);

  useEffect(() => {
    void loadClinicUsers();
  }, [loadClinicUsers]);

  useEffect(() => {
    void loadStatusHistory(selectedAppointmentId);
    void loadClinicalNotes(selectedAppointmentId);
  }, [loadClinicalNotes, loadStatusHistory, selectedAppointmentId]);

  useEffect(() => {
    if (isMobile) {
      setViewMode("list");
      return;
    }

    setFiltersOpen(false);
  }, [isMobile]);

  const appointmentViewModels = useMemo(() => {
    return appointments
      .map((appointment) => {
        const petName = firstRelationItem(appointment.pets)?.name ?? "Paciente não encontrado";
        const customerName =
          firstRelationItem(appointment.customers)?.full_name ?? "Tutor não encontrado";

        return {
          ...appointment,
          petName,
          customerName,
          typeName: typeLabel(appointment.appointment_type),
          displayNotes: appointment.notes ?? appointment.cancellation_reason
        } satisfies AppointmentViewModel;
      })
      .sort((left, right) => {
        const leftTime = new Date(left.scheduled_start).getTime();
        const rightTime = new Date(right.scheduled_start).getTime();
        return leftTime - rightTime;
      });
  }, [appointments]);

  const filteredAppointments = useMemo(() => {
    return appointmentViewModels.filter((appointment) => {
      const statusMatches =
        statusFilter === "todos" || appointment.status === (statusFilter as AppointmentStatus);
      const typeMatches =
        typeFilter === "todos" || appointment.appointment_type === (typeFilter as AppointmentType);

      if (!statusMatches || !typeMatches) return false;
      if (!deferredSearchTerm) return true;

      const haystack = [
        appointment.petName,
        appointment.customerName,
        appointment.typeName,
        appointment.displayNotes ?? "",
        appointment.cancellation_reason ?? "",
        statusLabel(appointment.status)
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(deferredSearchTerm);
    });
  }, [appointmentViewModels, deferredSearchTerm, statusFilter, typeFilter]);

  const selectedAppointment = useMemo(
    () => appointmentViewModels.find((item) => item.id === selectedAppointmentId) ?? null,
    [appointmentViewModels, selectedAppointmentId]
  );

  const clinicUserDirectory = useMemo(
    () => createClinicUserDirectoryMap(clinicUsers),
    [clinicUsers]
  );

  const cancelTarget = useMemo(
    () => appointments.find((item) => item.id === cancelId) ?? null,
    [appointments, cancelId]
  );

  const deleteTarget = useMemo(
    () => appointments.find((item) => item.id === deleteId) ?? null,
    [appointments, deleteId]
  );

  const selectedUsageSummary = useMemo(() => {
    if (!selectedAppointment?.customer_package_id) return null;
    if (!selectedAppointment.notes) return "Pacote vinculado ao atendimento.";
    return "Pacote vinculado ao atendimento e registrado nas observações.";
  }, [selectedAppointment]);

  const kpis = useMemo(() => {
    const scheduled = appointments.filter((item) => item.status === "scheduled").length;
    const inProgress = appointments.filter((item) => item.status === "in_progress").length;
    const completed = appointments.filter((item) => item.status === "completed").length;
    const cancelled = appointments.filter((item) => item.status === "cancelled").length;

    return {
      total: appointments.length,
      scheduled,
      inProgress,
      completed,
      cancelled
    };
  }, [appointments]);

  const hasActiveFilters = searchTerm.trim().length > 0 || statusFilter !== "todos" || typeFilter !== "todos";

  const boardColumns = useMemo(() => {
    return STATUS_COLUMN_ORDER.map((status) => ({
      status,
      label: statusColumnLabel(status),
      items: filteredAppointments.filter((appointment) => appointment.status === status)
    }));
  }, [filteredAppointments]);

  function clearFilters() {
    setSearchTerm("");
    setStatusFilter("todos");
    setTypeFilter("todos");
  }

  function focusAppointment(appointmentId: string, nextTab: DetailTab = "workflow") {
    setSelectedAppointmentId(appointmentId);
    setDetailTab(nextTab);
  }

  async function handleCreateAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!canWriteAgenda) {
      setErrorMessage("Seu perfil não possui permissão para criar atendimentos.");
      return;
    }

    if (!supabase) {
      setErrorMessage(SUPABASE_CLIENT_ERROR);
      return;
    }

    if (!customerId || !petId) {
      setErrorMessage("Selecione o tutor e o pet para abrir o atendimento.");
      return;
    }

    if (!scheduledStart || !scheduledEnd) {
      setErrorMessage("Informe início e fim do atendimento.");
      return;
    }

    const startDate = new Date(scheduledStart);
    const endDate = new Date(scheduledEnd);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setErrorMessage("Datas inválidas. Revise início e fim.");
      return;
    }

    if (endDate <= startDate) {
      setErrorMessage("O horário final precisa ser maior que o horário inicial.");
      return;
    }

    const { data, error } = await supabase
      .from("appointments")
      .insert({
        clinic_id: clinicId,
        customer_id: customerId,
        pet_id: petId,
        appointment_type: appointmentType,
        scheduled_start: startDate.toISOString(),
        scheduled_end: endDate.toISOString(),
        notes: notes.trim() || null,
        created_by: currentUserId
      })
      .select("id")
      .maybeSingle();

    if (error) {
      setErrorMessage("Não foi possível criar o atendimento.");
      return;
    }

    resetCreateForm();
    setCreateModalOpen(false);
    setDetailTab("workflow");
    setSuccessMessage("Atendimento criado com sucesso.");
    await loadData(true, data?.id ?? null);
  }

  async function updateAppointmentStatus(
    appointment: AppointmentRow,
    nextStatus: AppointmentStatus,
    reason?: string | null
  ) {
    if (!canWriteAgenda) {
      setErrorMessage("Seu perfil não possui permissão para atualizar atendimentos.");
      return false;
    }

    if (!supabase) {
      setErrorMessage(SUPABASE_CLIENT_ERROR);
      return false;
    }

    setProcessingAppointmentId(appointment.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { data, error } = await supabase.rpc("set_appointment_workflow_status", {
      p_appointment_id: appointment.id,
      p_next_status: nextStatus,
      p_cancellation_reason: nextStatus === "cancelled" ? reason?.trim() || null : null
    });

    setProcessingAppointmentId(null);

    if (error) {
      setErrorMessage(error.message || "Não foi possível atualizar o status do atendimento.");
      return false;
    }

    const result = (data ?? null) as
      | {
          financialQuoteId?: string | null;
          customerPackageId?: string | null;
          packageUsageCount?: number | null;
        }
      | null;

    const successParts = [formatOperationalMessage(nextStatus)];
    if (result?.financialQuoteId) {
      successParts.push("O lançamento financeiro foi criado automaticamente.");
    }
    if (result?.customerPackageId) {
      successParts.push(formatPackageConsumptionFeedback(result.packageUsageCount));
    }

    setSuccessMessage(successParts.join(" "));
    await loadData(true, appointment.id);
    await loadStatusHistory(appointment.id);
    return true;
  }

  function openCancelModal(appointmentId: string) {
    setCancelId(appointmentId);
    setCancelReason("");
  }

  async function handleCancelAppointment() {
    if (!cancelTarget) return;

    const normalizedReason = cancelReason.trim();
    if (normalizedReason.length < 3) {
      setErrorMessage("Informe um motivo de cancelamento com pelo menos 3 caracteres.");
      return;
    }

    const didCancel = await updateAppointmentStatus(cancelTarget, "cancelled", normalizedReason);
    if (didCancel) {
      setCancelId(null);
      setCancelReason("");
    }
  }

  function openFinancialQuote(quoteId: string) {
    router.push(`/orcamentos?quoteId=${quoteId}&mode=view`);
  }

  function openFollowUpDraft(appointment: AppointmentRow) {
    const pet = firstRelationItem(appointment.pets)?.name ?? "";
    const tutor = firstRelationItem(appointment.customers)?.full_name ?? "";
    const params = new URLSearchParams({
      novo: "1",
      customerId: appointment.customer_id,
      customerLabel: tutor,
      petId: appointment.pet_id,
      petLabel: pet,
      type: "consultation",
      followUpOf: appointment.id
    });

    router.push(`/agenda?${params.toString()}`);
  }

  function openNewCustomerRegistration() {
    router.push("/clientes");
  }

  function openNewPetRegistration() {
    router.push("/pets");
  }

  function openCustomerRecord(customerId: string) {
    router.push(`/clientes/${customerId}`);
  }

  function openAgendaDirection(appointment: AppointmentRow) {
    const pet = firstRelationItem(appointment.pets)?.name ?? "";
    const tutor = firstRelationItem(appointment.customers)?.full_name ?? "";
    const params = new URLSearchParams({
      novo: "1",
      customerId: appointment.customer_id,
      customerLabel: tutor,
      petId: appointment.pet_id,
      petLabel: pet,
      type: appointment.appointment_type
    });

    router.push(`/agenda?${params.toString()}`);
  }

  function directToClinicalVariant(noteType: string) {
    setDetailTab("clinical");
    setClinicalNoteType(noteType);

    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        const field = document.getElementById("clinical-note-text") as HTMLTextAreaElement | null;
        field?.focus();
      }, 0);
    }
  }

  async function handleCreateClinicalNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!canWriteAgenda) {
      setErrorMessage("Seu perfil não possui permissão para registrar prontuário.");
      return;
    }

    if (!supabase) {
      setErrorMessage(SUPABASE_CLIENT_ERROR);
      return;
    }

    if (!selectedAppointmentId) {
      setErrorMessage("Selecione um atendimento para registrar evolução clínica.");
      return;
    }

    const normalizedNote = clinicalNoteText.trim();
    if (normalizedNote.length < 3) {
      setErrorMessage("A anotação clínica precisa ter pelo menos 3 caracteres.");
      return;
    }

    const { error } = await supabase.from("appointment_clinical_notes").insert({
      clinic_id: clinicId,
      appointment_id: selectedAppointmentId,
      note_type: clinicalNoteType,
      note: normalizedNote,
      is_private: false,
      created_by: currentUserId
    });

    if (error) {
      setErrorMessage("Não foi possível registrar a anotação clínica.");
      return;
    }

    setClinicalNoteText("");
    setSuccessMessage("Anotação clínica registrada com sucesso.");
    await loadClinicalNotes(selectedAppointmentId);
  }

  async function handleDeleteAppointment() {
    if (!deleteTarget) return;

    if (!supabase) {
      setErrorMessage(SUPABASE_CLIENT_ERROR);
      return;
    }

    setProcessingAppointmentId(deleteTarget.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { error } = await supabase
      .from("appointments")
      .delete()
      .eq("clinic_id", clinicId)
      .eq("id", deleteTarget.id);

    setProcessingAppointmentId(null);

    if (error) {
      setErrorMessage("Não foi possível apagar o atendimento.");
      return;
    }

    setDeleteId(null);
    setSuccessMessage("Atendimento apagado com sucesso.");
    await loadData(true, selectedAppointmentId === deleteTarget.id ? null : selectedAppointmentId);
  }

  function renderAppointmentActions(row: AppointmentRow) {
    const isBusy = processingAppointmentId === row.id;
    const isSelected = selectedAppointmentId === row.id;

    return (
      <div className={styles.actionGroup} onClick={(event) => event.stopPropagation()}>
        {canWriteAgenda ? (
          <>
            {row.status === "scheduled" ? (
              <Button
                type="button"
                size="sm"
                onClick={() => void updateAppointmentStatus(row, "in_progress")}
                disabled={isBusy}
              >
                <Play size={13} /> Iniciar
              </Button>
            ) : null}
            {row.status === "in_progress" ? (
              <Button
                type="button"
                size="sm"
                onClick={() => void updateAppointmentStatus(row, "completed")}
                disabled={isBusy}
              >
                <CheckCircle2 size={13} /> Concluir
              </Button>
            ) : null}
            {row.status !== "completed" && row.status !== "cancelled" ? (
              <Button
                type="button"
                size="sm"
                variant="danger"
                onClick={() => openCancelModal(row.id)}
                disabled={isBusy}
              >
                <XCircle size={13} /> Cancelar
              </Button>
            ) : null}
            {(row.status === "completed" || row.status === "cancelled") ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void updateAppointmentStatus(row, "scheduled")}
                disabled={isBusy}
              >
                <Clock3 size={13} /> Reabrir
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setDeleteId(row.id)}
              disabled={isBusy}
            >
              <Trash2 size={13} /> Apagar
            </Button>
          </>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant={isSelected ? "secondary" : "ghost"}
          onClick={() => focusAppointment(row.id)}
        >
          {isSelected ? "Em foco" : "Selecionar"}
        </Button>
      </div>
    );
  }

  function renderBoardCard(row: AppointmentViewModel) {
    const isSelected = selectedAppointmentId === row.id;

    return (
      <article
        key={row.id}
        className={`${styles.boardCard}${isSelected ? ` ${styles.boardCardActive}` : ""}`}
        onClick={() => focusAppointment(row.id)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            focusAppointment(row.id);
          }
        }}
        role="button"
        tabIndex={0}
      >
        <div className={styles.cardTop}>
          <div className={styles.cardEntity}>
            <strong>{row.petName}</strong>
            <span>{row.customerName}</span>
          </div>
          <Badge variant={statusVariant(row.status)}>{statusLabel(row.status)}</Badge>
        </div>
        <div className={styles.cardMeta}>
          <span>{row.typeName}</span>
          <span>
            {toTimeLabel(row.scheduled_start)} - {toTimeLabel(row.scheduled_end)}
          </span>
        </div>
        {row.displayNotes ? <p className={styles.cardNote}>{row.displayNotes}</p> : null}
        {row.financial_quote_id ? <p className={styles.cardInfo}>Financeiro vinculado</p> : null}
        <div className={styles.actionsInline}>{renderAppointmentActions(row)}</div>
      </article>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Operação", "Atendimentos"]}
        title="Atendimentos"
        description={`Fluxo clínico da ${clinicName}.`}
        actions={
          <div className={styles.headerActions}>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadData(true)}
              disabled={loading || refreshing}
            >
              <RefreshCw size={15} className={refreshing ? styles.spin : undefined} /> Atualizar
            </Button>
            {canWriteAgenda ? (
              <Button
                type="button"
                onClick={() => {
                  resetCreateForm();
                  setCreateModalOpen(true);
                }}
              >
                <Stethoscope size={15} /> Abrir atendimento
              </Button>
            ) : null}
          </div>
        }
      />

      <MobilePageActions
        primaryAction={
          <Button
            type="button"
            onClick={() => {
              resetCreateForm();
              setCreateModalOpen(true);
            }}
            disabled={!canWriteAgenda}
          >
            <Stethoscope size={15} /> Abrir atendimento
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

      <Card className={styles.controlsSection}>
        <CardHeader
          title="Operação"
          actions={
            <Tabs
              value={viewMode}
              onChange={(value) => setViewMode(value as ViewMode)}
              options={[
                { value: "board", label: VIEW_MODE_OPTIONS[0].label },
                { value: "list", label: VIEW_MODE_OPTIONS[1].label }
              ]}
            />
          }
        />
        <CardBody>
          {isMobile ? (
            <div className={styles.mobileFilterSummary}>
              <div className={styles.mobileFilterChips}>
                {searchTerm.trim() ? <Badge variant="gray">{`Busca: ${searchTerm.trim()}`}</Badge> : null}
                {statusFilter !== "todos" ? (
                  <Badge variant="gray">
                    {`Status: ${FILTER_STATUS_OPTIONS.find((option) => option.value === statusFilter)?.label ?? statusFilter}`}
                  </Badge>
                ) : null}
                {typeFilter !== "todos" ? (
                  <Badge variant="gray">
                    {`Tipo: ${APPOINTMENT_TYPE_OPTIONS.find((option) => option.value === typeFilter)?.label ?? typeFilter}`}
                  </Badge>
                ) : null}
                {!hasActiveFilters ? <Badge variant="gray">Sem filtros ativos</Badge> : null}
              </div>
              <Button type="button" variant="secondary" onClick={() => setFiltersOpen(true)}>
                Abrir filtros
              </Button>
            </div>
          ) : null}
          {!isMobile ? <div className={styles.filtersGrid}>
            <Input
              id="appointments-search"
              label="Buscar"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Tutor, pet, observação ou motivo"
            />
            <Select
              id="appointments-status"
              label="Status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={FILTER_STATUS_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label
              }))}
            />
            <Select
              id="appointments-type"
              label="Tipo"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              options={APPOINTMENT_TYPE_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label
              }))}
            />
          </div> : null}
          <div className={styles.toolbar}>
            <div className={styles.toolbarLeft}>
              <span className={styles.viewModeBadge}>
                {viewMode === "board" ? <LayoutGrid size={13} /> : <List size={13} />}
                {filteredAppointments.length} em exibição
              </span>
            </div>
            <div className={styles.toolbarRight}>
              {hasActiveFilters ? (
                <Button type="button" variant="secondary" size="sm" onClick={clearFilters}>
                  Limpar filtros
                </Button>
              ) : null}
            </div>
          </div>
        </CardBody>
      </Card>

      <Drawer
        open={filtersOpen}
        title="Filtros"
        subtitle="Refine a fila por busca, status e tipo."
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
        <div className={styles.filtersDrawerBody}>
          <Input
            id="appointments-search-mobile"
            label="Buscar"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Tutor, pet, observaÃ§Ã£o ou motivo"
          />
          <Select
            id="appointments-status-mobile"
            label="Status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            options={FILTER_STATUS_OPTIONS.map((option) => ({
              value: option.value,
              label: option.label
            }))}
          />
          <Select
            id="appointments-type-mobile"
            label="Tipo"
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            options={APPOINTMENT_TYPE_OPTIONS.map((option) => ({
              value: option.value,
              label: option.label
            }))}
          />
        </div>
      </Drawer>

      <section className={styles.kpiGrid}>
        <article className={`${styles.kpiCard} ${styles.toneBlue}`}>
          <div className={styles.kpiIconWrap}>
            <Clock3 size={16} />
          </div>
          <div className={styles.kpiContent}>
            <p className={styles.kpiLabel}>Na fila</p>
            <p className={styles.kpiValue}>{kpis.scheduled}</p>
            <p className={styles.kpiHint}>Status agendado</p>
          </div>
        </article>
        <article className={`${styles.kpiCard} ${styles.toneOrange}`}>
          <div className={styles.kpiIconWrap}>
            <Play size={16} />
          </div>
          <div className={styles.kpiContent}>
            <p className={styles.kpiLabel}>Em andamento</p>
            <p className={styles.kpiValue}>{kpis.inProgress}</p>
            <p className={styles.kpiHint}>Em atendimento</p>
          </div>
        </article>
        <article className={`${styles.kpiCard} ${styles.toneGreen}`}>
          <div className={styles.kpiIconWrap}>
            <CheckCircle2 size={16} />
          </div>
          <div className={styles.kpiContent}>
            <p className={styles.kpiLabel}>Concluídos</p>
            <p className={styles.kpiValue}>{kpis.completed}</p>
            <p className={styles.kpiHint}>Encerrados</p>
          </div>
        </article>
        <article className={`${styles.kpiCard} ${styles.toneRed}`}>
          <div className={styles.kpiIconWrap}>
            <XCircle size={16} />
          </div>
          <div className={styles.kpiContent}>
            <p className={styles.kpiLabel}>Cancelados</p>
            <p className={styles.kpiValue}>{kpis.cancelled}</p>
            <p className={styles.kpiHint}>{kpis.total} no total</p>
          </div>
        </article>
      </section>

      <section className={styles.workspaceGrid}>
        <Card className={styles.queuePanel}>
          <CardHeader
            title="Fila"
            actions={<Badge variant="gray">{filteredAppointments.length}</Badge>}
          />
          <CardBody className={styles.panelBody}>
            {viewMode === "board" ? (
              <section className={styles.board}>
                {boardColumns.map((column) => (
                  <article key={column.status} className={styles.column}>
                    <header className={styles.columnHeader}>
                      <span>{column.label}</span>
                      <Badge variant="gray">{column.items.length}</Badge>
                    </header>
                    <div className={styles.columnBody}>
                      {column.items.length === 0 ? (
                        <p className={styles.muted}>
                          {loading ? "Carregando..." : "Sem itens neste status"}
                        </p>
                      ) : (
                        column.items.map((appointment) => renderBoardCard(appointment))
                      )}
                    </div>
                  </article>
                ))}
              </section>
            ) : (
              <>
                <div className={styles.tableDesktop}>
                  <DataTable
                    data={filteredAppointments}
                    totalLabel={`${filteredAppointments.length} atendimento(s) listado(s)`}
                    emptyMessage={loading ? "Carregando atendimentos..." : "Nenhum atendimento encontrado."}
                    mobileLayout={{
                      title: (row) => row.petName,
                      subtitle: (row) => row.customerName,
                      badges: (row) => <Badge variant={statusVariant(row.status)}>{statusLabel(row.status)}</Badge>,
                      fields: [
                        {
                          label: "Janela",
                          render: (row) => (
                            <div className={styles.entityCell}>
                              <strong>{toDateTimeLabel(row.scheduled_start)}</strong>
                              <span>atÃ© {toDateTimeLabel(row.scheduled_end)}</span>
                            </div>
                          )
                        },
                        {
                          label: "Tipo",
                          render: (row) => row.typeName
                        },
                        {
                          label: "ObservaÃ§Ãµes",
                          render: (row) => row.displayNotes ?? "Sem observaÃ§Ã£o",
                          hideIfEmpty: false
                        }
                      ],
                      actions: (row) => <div className={styles.actionsInline}>{renderAppointmentActions(row)}</div>
                    }}
                    columns={[
                      {
                        key: "petName",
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
                        header: "Tipo",
                        render: (row) => (
                          <div className={styles.entityCell}>
                            <strong>{row.typeName}</strong>
                            <span>{row.displayNotes ?? "Sem observação"}</span>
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
                        key: "id",
                        header: "Ações",
                        render: (row) => <div className={styles.actionsInline}>{renderAppointmentActions(row)}</div>
                      }
                    ]}
                  />
                </div>

                <div className={styles.mobileList}>
                  {filteredAppointments.length === 0 ? (
                    <p className={styles.muted}>
                      {loading ? "Carregando atendimentos..." : "Nenhum atendimento encontrado."}
                    </p>
                  ) : (
                    filteredAppointments.map((appointment) => renderBoardCard(appointment))
                  )}
                </div>
              </>
            )}
          </CardBody>
        </Card>

        <Card className={styles.detailPanel}>
          {!selectedAppointment ? (
            <CardBody className={styles.emptyPanel}>
              <EmptyState
                title="Nenhum atendimento em foco"
                description="Escolha um item na fila para abrir o workspace."
                action={
                  canWriteAgenda ? (
                    <Button
                      type="button"
                      onClick={() => {
                        resetCreateForm();
                        setCreateModalOpen(true);
                      }}
                    >
                      <Stethoscope size={15} /> Abrir atendimento
                    </Button>
                  ) : null
                }
              />
            </CardBody>
          ) : (
            <>
              <CardHeader
                title={selectedAppointment.petName}
                description={`${selectedAppointment.customerName} • ${selectedAppointment.typeName}`}
                actions={
                  <div className={styles.detailHeaderActions}>
                    <Badge variant={statusVariant(selectedAppointment.status)}>
                      {statusLabel(selectedAppointment.status)}
                    </Badge>
                  </div>
                }
              />
              <CardBody className={styles.detailBody}>
                <Tabs
                  value={detailTab}
                  options={[...DETAIL_TAB_OPTIONS]}
                  onChange={(value) => setDetailTab(value as DetailTab)}
                />

                {detailTab === "workflow" ? (
                  <div className={styles.panelStack}>
                    <div className={styles.detailActionBar}>
                      {selectedAppointment.status === "scheduled" ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void updateAppointmentStatus(selectedAppointment, "in_progress")}
                          disabled={processingAppointmentId === selectedAppointment.id}
                        >
                          <Play size={13} /> Iniciar
                        </Button>
                      ) : null}
                      {selectedAppointment.status === "in_progress" ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void updateAppointmentStatus(selectedAppointment, "completed")}
                          disabled={processingAppointmentId === selectedAppointment.id}
                        >
                          <CheckCircle2 size={13} /> Concluir
                        </Button>
                      ) : null}
                      {selectedAppointment.status !== "completed" &&
                      selectedAppointment.status !== "cancelled" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          onClick={() => openCancelModal(selectedAppointment.id)}
                          disabled={processingAppointmentId === selectedAppointment.id}
                        >
                          <XCircle size={13} /> Cancelar
                        </Button>
                      ) : null}
                      {(selectedAppointment.status === "completed" ||
                        selectedAppointment.status === "cancelled") ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => void updateAppointmentStatus(selectedAppointment, "scheduled")}
                          disabled={processingAppointmentId === selectedAppointment.id}
                        >
                          <Clock3 size={13} /> Reabrir
                        </Button>
                      ) : null}
                      {canWriteAgenda ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeleteId(selectedAppointment.id)}
                          disabled={processingAppointmentId === selectedAppointment.id}
                        >
                          <Trash2 size={13} /> Apagar
                        </Button>
                      ) : null}
                    </div>

                    <div className={styles.summaryGrid}>
                      <article className={styles.summaryCard}>
                        <span className={styles.summaryLabel}>Janela</span>
                        <strong>{toDateTimeLabel(selectedAppointment.scheduled_start)}</strong>
                        <p>até {toDateTimeLabel(selectedAppointment.scheduled_end)}</p>
                      </article>
                      <article className={styles.summaryCard}>
                        <span className={styles.summaryLabel}>Registro</span>
                        <strong>#{selectedAppointment.id.slice(0, 8).toUpperCase()}</strong>
                        <p>{toDateTimeLabel(selectedAppointment.created_at)}</p>
                      </article>
                      <article className={styles.summaryCard}>
                        <span className={styles.summaryLabel}>Financeiro</span>
                        <strong>
                          {selectedAppointment.financial_quote_id ? "Vinculado" : "Pendente"}
                        </strong>
                        <p>
                          {selectedAppointment.financial_quote_id
                            ? "Lançamento criado"
                            : "Sem lançamento"}
                        </p>
                      </article>
                      <article className={styles.summaryCard}>
                        <span className={styles.summaryLabel}>Pacote</span>
                        <strong>
                          {selectedAppointment.customer_package_id ? "Vinculado" : "Sem pacote"}
                        </strong>
                        <p>{selectedUsageSummary ?? "Nenhum consumo vinculado"}</p>
                      </article>
                    </div>

                    <section className={styles.detailSection}>
                      <div className={styles.sectionHeaderRow}>
                        <h3>Observações</h3>
                      </div>
                      <div className={styles.notePanel}>
                        <p>{selectedAppointment.notes?.trim() || "Sem observações operacionais."}</p>
                        {selectedAppointment.cancellation_reason ? (
                          <div className={styles.inlineAlert}>
                            <strong>Cancelamento</strong>
                            <p>{selectedAppointment.cancellation_reason}</p>
                          </div>
                        ) : null}
                      </div>
                    </section>
                  </div>
                ) : null}

                {detailTab === "routing" ? (
                  <div className={styles.directionGrid}>
                    <article className={styles.directionCard}>
                      <div className={styles.sectionHeaderRow}>
                        <h3>Cadastros</h3>
                      </div>
                      <div className={styles.directionActions}>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            resetCreateForm();
                            setCreateModalOpen(true);
                          }}
                        >
                          <Plus size={13} /> Atendimento
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={openNewCustomerRegistration}
                        >
                          <Plus size={13} /> Cliente
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={openNewPetRegistration}
                        >
                          <Plus size={13} /> Pet
                        </Button>
                      </div>
                    </article>

                    <article className={styles.directionCard}>
                      <div className={styles.sectionHeaderRow}>
                        <h3>Prontuário</h3>
                      </div>
                      <div className={styles.directionActions}>
                        {NOTE_TYPE_OPTIONS.map((option) => (
                          <Button
                            key={`route-${option.value}`}
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => directToClinicalVariant(option.value)}
                          >
                            <FileText size={13} /> {option.label}
                          </Button>
                        ))}
                      </div>
                    </article>

                    <article className={styles.directionCard}>
                      <div className={styles.sectionHeaderRow}>
                        <h3>Encaminhar</h3>
                      </div>
                      <div className={styles.directionActions}>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => openCustomerRecord(selectedAppointment.customer_id)}
                        >
                          <ExternalLink size={13} /> Cliente
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => openAgendaDirection(selectedAppointment)}
                        >
                          <ExternalLink size={13} /> Agenda
                        </Button>
                        {selectedAppointment.financial_quote_id ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => openFinancialQuote(selectedAppointment.financial_quote_id!)}
                          >
                            <ExternalLink size={13} /> Financeiro
                          </Button>
                        ) : null}
                        {selectedAppointment.status === "completed" &&
                        selectedAppointment.appointment_type === "consultation" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => openFollowUpDraft(selectedAppointment)}
                          >
                            <Plus size={13} /> Retorno
                          </Button>
                        ) : null}
                      </div>
                    </article>
                  </div>
                ) : null}

                {detailTab === "clinical" ? (
                  <div className={styles.panelStack}>
                    <section className={styles.detailSection}>
                      <div className={styles.noteTypeRow}>
                        {NOTE_TYPE_OPTIONS.map((option) => (
                          <Button
                            key={option.value}
                            type="button"
                            size="sm"
                            variant={clinicalNoteType === option.value ? "secondary" : "ghost"}
                            onClick={() => setClinicalNoteType(option.value)}
                          >
                            <FileText size={13} /> {option.label}
                          </Button>
                        ))}
                      </div>
                      <form className={styles.clinicalForm} onSubmit={handleCreateClinicalNote}>
                        <Textarea
                          id="clinical-note-text"
                          label="Registro"
                          value={clinicalNoteText}
                          onChange={(event) => setClinicalNoteText(event.target.value)}
                          rows={5}
                          required
                        />
                        <div className={styles.formActions}>
                          <Button type="submit" disabled={!canWriteAgenda || !selectedAppointmentId}>
                            <FileText size={15} /> Registrar
                          </Button>
                        </div>
                      </form>
                    </section>

                    <section className={styles.detailSection}>
                      <div className={styles.sectionHeaderRow}>
                        <h3>Registros</h3>
                        <Badge variant="gray">{clinicalNotes.length}</Badge>
                      </div>
                      {notesLoading ? (
                        <p className={styles.muted}>Carregando...</p>
                      ) : clinicalNotes.length === 0 ? (
                        <EmptyState
                          title="Sem registros"
                          description="Nenhuma anotação lançada para este atendimento."
                        />
                      ) : (
                        <div className={styles.timelineList}>
                          {clinicalNotes.map((note) => (
                            <article key={note.id} className={styles.timelineCard}>
                              <div className={styles.timelineHeader}>
                                <Badge variant="gray">{clinicalNoteTypeLabel(note.note_type)}</Badge>
                                <span>{toDateTimeLabel(note.created_at)}</span>
                              </div>
                              <p>{note.note}</p>
                              <small>
                                Registrado por{" "}
                                {formatClinicUserName(note.created_by, clinicUserDirectory)}
                              </small>
                            </article>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                ) : null}

                {detailTab === "history" ? (
                  <section className={styles.detailSection}>
                    <div className={styles.sectionHeaderRow}>
                      <h3>Histórico</h3>
                      <Badge variant="gray">{statusHistory.length}</Badge>
                    </div>
                    {historyLoading ? (
                      <p className={styles.muted}>Carregando...</p>
                    ) : statusHistory.length === 0 ? (
                      <EmptyState
                        title="Sem eventos"
                        description="Nenhuma transição registrada para este atendimento."
                      />
                    ) : (
                      <div className={styles.timelineList}>
                        {statusHistory.map((event) => (
                          <article key={event.id} className={styles.timelineCard}>
                            <div className={styles.timelineHeader}>
                              <Badge variant={statusVariant(event.to_status)}>
                                {statusLabel(event.to_status)}
                              </Badge>
                              <span>{toDateTimeLabel(event.changed_at)}</span>
                            </div>
                            <p>{statusLabel(event.from_status)} para {statusLabel(event.to_status)}</p>
                            <small>
                              {event.reason ? `${event.reason} • ` : ""}
                              {formatClinicUserName(event.changed_by, clinicUserDirectory)}
                            </small>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                ) : null}
              </CardBody>
            </>
          )}
        </Card>
      </section>

      <Modal
        open={createModalOpen}
        title="Abrir atendimento"
        mobilePresentation="full-screen"
        mobileSubtitle="Defina tutor, paciente, tipo e janela para abrir o fluxo clínico."
        onClose={() => setCreateModalOpen(false)}
        bodyClassName={styles.modalBody}
      >
        <form className={styles.modalForm} onSubmit={handleCreateAppointment}>
          <div className={styles.formGrid}>
            <AutocompleteSelect
              id="appointment-customer"
              label="Tutor"
              helpText="Cliente responsável pelo paciente."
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
              disabled={!canReadCustomers}
              noResultsText={
                canReadCustomers ? "Nenhum tutor encontrado" : "Sem permissão para ler clientes"
              }
              required
            />
            <AutocompleteSelect
              id="appointment-pet"
              label="Paciente"
              helpText="Pet que será atendido."
              value={petId}
              selectedLabel={petLabel}
              onSelectedLabelChange={setPetLabel}
              onChange={setPetId}
              onSearch={loadPetOptions}
              placeholder={customerId ? "Digite o nome do pet" : "Selecione o tutor primeiro"}
              disabled={!canReadPets || !customerId}
              noResultsText={
                customerId ? "Nenhum pet encontrado" : "Selecione o tutor para buscar pets"
              }
              required
            />
            <Select
              id="appointment-type"
              label="Tipo"
              value={appointmentType}
              onChange={(event) => setAppointmentType(event.target.value as AppointmentType)}
              options={APPOINTMENT_TYPE_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label
              }))}
            />
            <Input
              id="appointment-start"
              type="datetime-local"
              label="Início"
              value={scheduledStart}
              onChange={(event) => setScheduledStart(event.target.value)}
              required
            />
            <Input
              id="appointment-end"
              type="datetime-local"
              label="Fim"
              value={scheduledEnd}
              onChange={(event) => setScheduledEnd(event.target.value)}
              required
            />
            <Textarea
              id="appointment-notes"
              label="Observações"
              helpText="Contexto inicial, preparo ou recados operacionais."
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={4}
            />
          </div>
          <div className={styles.formActions}>
            <Button type="button" variant="ghost" onClick={() => setCreateModalOpen(false)}>
              Fechar
            </Button>
            <Button type="submit" disabled={!canWriteAgenda}>
              <Stethoscope size={15} /> Confirmar abertura
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(cancelTarget)}
        title="Cancelar atendimento"
        mobilePresentation="full-screen"
        mobileSubtitle="Registre o motivo do cancelamento antes de seguir."
        onClose={() => {
          setCancelId(null);
          setCancelReason("");
        }}
        bodyClassName={styles.modalBody}
      >
        <div className={styles.modalStack}>
          <p className={styles.modalLead}>
            Informe o motivo do cancelamento para manter a rastreabilidade operacional do atendimento.
          </p>
          {cancelTarget ? (
            <div className={styles.inlineMeta}>
              <strong>{firstRelationItem(cancelTarget.pets)?.name ?? "Paciente"}</strong>
              <span>{firstRelationItem(cancelTarget.customers)?.full_name ?? "Tutor não encontrado"}</span>
            </div>
          ) : null}
          <Textarea
            id="appointment-cancel-reason"
            label="Motivo do cancelamento"
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            rows={4}
            required
          />
          <div className={styles.formActions}>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setCancelId(null);
                setCancelReason("");
              }}
            >
              Voltar
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => void handleCancelAppointment()}
              disabled={!cancelTarget || processingAppointmentId === cancelTarget.id}
            >
              <XCircle size={15} /> Confirmar cancelamento
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        title="Apagar atendimento"
        mobilePresentation="sheet"
        onClose={() => setDeleteId(null)}
        bodyClassName={styles.modalBody}
      >
        <div className={styles.deleteConfirm}>
          <p className={styles.deleteConfirmNotice}>
            Esta ação apaga o atendimento e o histórico clínico vinculado. Use apenas quando o registro não deve permanecer no sistema.
          </p>
          {deleteTarget ? (
            <div className={styles.deleteConfirmMeta}>
              <strong>{firstRelationItem(deleteTarget.pets)?.name ?? "Paciente"}</strong>
              <p>{firstRelationItem(deleteTarget.customers)?.full_name ?? "Tutor não encontrado"}</p>
              <p>{toDateTimeLabel(deleteTarget.scheduled_start)}</p>
            </div>
          ) : null}
          <div className={styles.formActions}>
            <Button type="button" variant="ghost" onClick={() => setDeleteId(null)}>
              Manter atendimento
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => void handleDeleteAppointment()}
              disabled={!deleteTarget || processingAppointmentId === deleteTarget.id}
            >
              <Trash2 size={15} /> Apagar definitivamente
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
