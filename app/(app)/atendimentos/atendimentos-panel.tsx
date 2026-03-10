"use client";

import {
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileText,
  Play,
  Plus,
  RefreshCw,
  Stethoscope,
  XCircle
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import {
  AutocompleteSelect,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CollapsibleCardSection,
  DataTable,
  Input,
  Select,
  Textarea
} from "@/components/ui";
import { searchCustomerOptions, searchPetOptions } from "@/lib/fk-autocomplete";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./atendimentos.module.css";

type AppointmentStatus = "scheduled" | "in_progress" | "completed" | "cancelled";
type AppointmentType = "consultation" | "vaccine" | "exam" | "surgery" | "grooming";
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

interface AtendimentosPanelProps {
  clinicId: string;
  clinicName: string;
  currentUserId: string;
  canWriteAgenda: boolean;
  canReadCustomers: boolean;
  canReadPets: boolean;
}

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

function toLocalDateTimeInput(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  const hour = String(value.getHours()).padStart(2, "0");
  const minute = String(value.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

function shortUserId(value: string | null) {
  if (!value) return "Sistema";
  return `${value.slice(0, 8)}...`;
}

export function AtendimentosPanel({
  clinicId,
  clinicName,
  currentUserId,
  canWriteAgenda,
  canReadCustomers,
  canReadPets
}: AtendimentosPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [statusHistory, setStatusHistory] = useState<AppointmentStatusHistoryRow[]>([]);
  const [clinicalNotes, setClinicalNotes] = useState<ClinicalNoteRow[]>([]);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingAppointmentId, setProcessingAppointmentId] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [notesLoading, setNotesLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [typeFilter, setTypeFilter] = useState("todos");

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
  const [clinicalNoteType, setClinicalNoteType] = useState("evolution");
  const [clinicalNoteText, setClinicalNoteText] = useState("");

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

      const appointmentsPromise = supabase
        .from("appointments")
        .select(
          "id, customer_id, pet_id, professional_id, appointment_type, scheduled_start, scheduled_end, status, cancellation_reason, notes, customer_package_id, financial_quote_id, follow_up_of_appointment_id, created_at, customers(full_name), pets!appointments_pet_clinic_fk(name)"
        )
        .eq("clinic_id", clinicId)
        .order("scheduled_start", { ascending: false })
        .limit(700);

      const appointmentsResult = await appointmentsPromise;

      if (appointmentsResult.error) {
        setErrorMessage("Não foi possível carregar os dados de atendimentos.");
      }

      const nextAppointments = (appointmentsResult.data ?? []) as AppointmentRow[];
      setAppointments(nextAppointments);
      setSelectedAppointmentId((currentValue) => {
        if (currentValue && nextAppointments.some((item) => item.id === currentValue)) {
          return currentValue;
        }
        return nextAppointments[0]?.id ?? null;
      });

      setLoading(false);
      setRefreshing(false);
    },
    [clinicId, supabase]
  );

  const loadStatusHistory = useCallback(
    async (appointmentId: string | null) => {
      if (!supabase || !appointmentId) {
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
      if (!supabase || !appointmentId) {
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

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    void loadStatusHistory(selectedAppointmentId);
  }, [loadStatusHistory, selectedAppointmentId]);

  useEffect(() => {
    void loadClinicalNotes(selectedAppointmentId);
  }, [loadClinicalNotes, selectedAppointmentId]);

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

  const filteredAppointments = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    return appointments.filter((appointment) => {
      const statusMatches =
        statusFilter === "todos" || appointment.status === (statusFilter as AppointmentStatus);
      const typeMatches =
        typeFilter === "todos" || appointment.appointment_type === (typeFilter as AppointmentType);
      if (!statusMatches || !typeMatches) return false;
      if (!normalizedSearch) return true;

      const pet = firstRelationItem(appointment.pets)?.name ?? "";
      const tutor = firstRelationItem(appointment.customers)?.full_name ?? "";
      const haystack = [
        pet,
        tutor,
        typeLabel(appointment.appointment_type),
        appointment.notes ?? "",
        appointment.cancellation_reason ?? ""
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [appointments, searchTerm, statusFilter, typeFilter]);

  const selectedAppointment = useMemo(
    () => appointments.find((item) => item.id === selectedAppointmentId) ?? null,
    [appointments, selectedAppointmentId]
  );

  const kpis = useMemo(() => {
    const scheduled = appointments.filter((item) => item.status === "scheduled").length;
    const inProgress = appointments.filter((item) => item.status === "in_progress").length;
    const completed = appointments.filter((item) => item.status === "completed").length;
    const cancelled = appointments.filter((item) => item.status === "cancelled").length;
    return { scheduled, inProgress, completed, cancelled };
  }, [appointments]);

  async function handleCreateAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!canWriteAgenda) {
      setErrorMessage("Seu perfil não possui permissão para criar atendimentos.");
      return;
    }

    if (!supabase) return;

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

    const { error } = await supabase.from("appointments").insert({
      clinic_id: clinicId,
      customer_id: customerId,
      pet_id: petId,
      appointment_type: appointmentType,
      scheduled_start: startDate.toISOString(),
      scheduled_end: endDate.toISOString(),
      notes: notes.trim() || null,
      created_by: currentUserId
    });

    if (error) {
      setErrorMessage("Não foi possível criar o atendimento.");
      return;
    }

    setCustomerId("");
    setCustomerLabel("");
    setPetId("");
    setPetLabel("");
    setAppointmentType("consultation");
    setNotes("");
    setSuccessMessage("Atendimento criado com sucesso.");
    await loadData(true);
  }

  async function updateAppointmentStatus(
    appointment: AppointmentRow,
    nextStatus: AppointmentStatus
  ) {
    if (!canWriteAgenda || !supabase) return;

    let cancellationReason: string | null = null;
    if (nextStatus === "cancelled") {
      const reason = window.prompt("Informe o motivo do cancelamento:");
      if (reason === null) return;
      if (reason.trim().length < 3) {
        setErrorMessage("Informe um motivo de cancelamento com pelo menos 3 caracteres.");
        return;
      }
      cancellationReason = reason.trim();
    }

    setProcessingAppointmentId(appointment.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { data, error } = await supabase.rpc("set_appointment_workflow_status", {
      p_appointment_id: appointment.id,
      p_next_status: nextStatus,
      p_cancellation_reason: nextStatus === "cancelled" ? cancellationReason : null
    });

    setProcessingAppointmentId(null);

    if (error) {
      setErrorMessage(error.message || "Não foi possível atualizar o status do atendimento.");
      return;
    }

    const result = (data ?? null) as
      | {
          financialQuoteId?: string | null;
          customerPackageId?: string | null;
          packageUsageCount?: number | null;
        }
      | null;
    const successParts = ["Status do atendimento atualizado."];
    if (result?.financialQuoteId) {
      successParts.push("O financeiro foi lançado automaticamente.");
    }
    if (result?.customerPackageId) {
      successParts.push(
        (result.packageUsageCount ?? 0) > 1
          ? "Os itens do pacote do cliente foram consumidos."
          : "O item do pacote do cliente foi consumido."
      );
    }
    setSuccessMessage(successParts.join(" "));
    await loadData(true);
  }

  function openFinancialQuote(quoteId: string) {
    if (typeof window === "undefined") return;
    window.location.assign(`/orcamentos?quoteId=${quoteId}&mode=view`);
  }

  function openFollowUpDraft(appointment: AppointmentRow) {
    if (typeof window === "undefined") return;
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
    window.location.assign(`/agenda?${params.toString()}`);
  }

  async function handleCreateClinicalNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!canWriteAgenda) {
      setErrorMessage("Seu perfil não possui permissão para registrar prontuário.");
      return;
    }

    if (!supabase) return;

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
      setErrorMessage("Não foi possível registrar a evolução clínica.");
      return;
    }

    setClinicalNoteText("");
    setSuccessMessage("Evolução clínica registrada com sucesso.");
    await loadClinicalNotes(selectedAppointmentId);
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Operação", "Atendimentos"]}
        title="Atendimentos"
        description={`Abertura, execução e rastreabilidade dos atendimentos da ${clinicName}.`}
        actions={
          <Button
            type="button"
            variant="secondary"
            onClick={() => void loadData(true)}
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
          <p className={styles.kpiLabel}>Agendados</p>
          <p className={styles.kpiValue}>{kpis.scheduled}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Em atendimento</p>
          <p className={styles.kpiValue}>{kpis.inProgress}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Concluídos</p>
          <p className={styles.kpiValue}>{kpis.completed}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Cancelados</p>
          <p className={styles.kpiValue}>{kpis.cancelled}</p>
        </article>
      </section>

      <Card>
        <CardHeader
          title="Novo atendimento"
          description="Abra o atendimento com horário previsto e vínculo de tutor/pet."
        />
        <CardBody>
          <form className={styles.formGrid} onSubmit={handleCreateAppointment}>
            <AutocompleteSelect
              id="appointment-customer"
              label="Tutor"
              helpText="Cliente responsável pelo pet."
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
                canReadCustomers
                  ? "Nenhum tutor encontrado"
                  : "Sem permissão para ler clientes"
              }
              required
            />
            <AutocompleteSelect
              id="appointment-pet"
              label="Pet"
              helpText="Paciente atendido."
              value={petId}
              selectedLabel={petLabel}
              onSelectedLabelChange={setPetLabel}
              onChange={setPetId}
              onSearch={loadPetOptions}
              placeholder={
                customerId ? "Digite o nome do pet" : "Selecione o tutor primeiro"
              }
              disabled={!canReadPets || !customerId}
              noResultsText={
                customerId
                  ? "Nenhum pet encontrado"
                  : "Selecione o tutor para buscar pets"
              }
              required
            />
            <Select
              id="appointment-type"
              label="Tipo"
              helpText="Define o fluxo principal do atendimento."
              value={appointmentType}
              onChange={(event) => setAppointmentType(event.target.value as AppointmentType)}
              options={[
                { value: "consultation", label: "Consulta" },
                { value: "vaccine", label: "Vacina" },
                { value: "exam", label: "Exame" },
                { value: "surgery", label: "Cirurgia" },
                { value: "grooming", label: "Banho e tosa" }
              ]}
            />
            <Input
              id="appointment-start"
              type="datetime-local"
              label="Início"
              helpText="Data e hora previstas para início."
              value={scheduledStart}
              onChange={(event) => setScheduledStart(event.target.value)}
              required
            />
            <Input
              id="appointment-end"
              type="datetime-local"
              label="Fim"
              helpText="Data e hora previstas para conclusão."
              value={scheduledEnd}
              onChange={(event) => setScheduledEnd(event.target.value)}
              required
            />
            <Textarea
              id="appointment-notes"
              label="Observações"
              helpText="Queixa principal, preparo ou observações operacionais."
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
            />
            <div className={styles.formActions}>
              <Button type="submit" disabled={!canWriteAgenda || loading}>
                <Stethoscope size={15} /> Abrir atendimento
              </Button>
              {!canWriteAgenda ? (
                <span className={styles.muted}>Sem permissão `agenda.write`</span>
              ) : null}
            </div>
          </form>
        </CardBody>
      </Card>

      <CollapsibleCardSection
        title="Fila de atendimentos"
        description="Filtre por tipo e status para executar a rotina operacional."
        storageKey="atendimentos.fila"
      >
          <div className={styles.filtersGrid}>
            <Input
              id="appointments-search"
              label="Buscar atendimento"
              helpText="Filtre por tutor, pet, observações ou motivo de cancelamento."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Tutor, pet, observações ou motivo"
            />
            <Select
              id="appointments-status"
              label="Status"
              helpText="Etapa atual do atendimento."
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { value: "todos", label: "Todos" },
                { value: "scheduled", label: "Agendado" },
                { value: "in_progress", label: "Em atendimento" },
                { value: "completed", label: "Concluído" },
                { value: "cancelled", label: "Cancelado" }
              ]}
            />
            <Select
              id="appointments-type"
              label="Tipo"
              helpText="Natureza principal do atendimento."
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              options={[
                { value: "todos", label: "Todos" },
                { value: "consultation", label: "Consulta" },
                { value: "vaccine", label: "Vacina" },
                { value: "exam", label: "Exame" },
                { value: "surgery", label: "Cirurgia" },
                { value: "grooming", label: "Banho e tosa" }
              ]}
            />
          </div>

          <DataTable
            data={filteredAppointments}
            totalLabel={`${filteredAppointments.length} atendimento(s) listado(s)`}
            emptyMessage={loading ? "Carregando atendimentos..." : "Nenhum atendimento encontrado."}
            columns={[
              {
                key: "pet_id",
                header: "Paciente",
                render: (row) => {
                  const pet = firstRelationItem(row.pets)?.name ?? "Pet não encontrado";
                  const tutor =
                    firstRelationItem(row.customers)?.full_name ?? "Tutor não encontrado";
                  return (
                    <div className={styles.entityCell}>
                      <strong>{pet}</strong>
                      <span>{tutor}</span>
                    </div>
                  );
                }
              },
              {
                key: "appointment_type",
                header: "Tipo",
                render: (row) => typeLabel(row.appointment_type)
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
                key: "status",
                header: "Status",
                render: (row) => <Badge variant={statusVariant(row.status)}>{statusLabel(row.status)}</Badge>
              },
              {
                key: "notes",
                header: "Observações",
                render: (row) => row.notes ?? row.cancellation_reason ?? "-"
              },
              {
                key: "id",
                header: "Ações",
                render: (row) => (
                  <div className={styles.actionsInline}>
                    {row.financial_quote_id ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => openFinancialQuote(row.financial_quote_id!)}
                      >
                        <ExternalLink size={13} /> Financeiro
                      </Button>
                    ) : null}
                    {canWriteAgenda ? (
                      <>
                        {row.status === "scheduled" ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void updateAppointmentStatus(row, "in_progress")}
                            disabled={processingAppointmentId === row.id}
                          >
                            <Play size={13} /> Iniciar
                          </Button>
                        ) : null}
                        {row.status === "in_progress" ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void updateAppointmentStatus(row, "completed")}
                            disabled={processingAppointmentId === row.id}
                          >
                            <CheckCircle2 size={13} /> Concluir
                          </Button>
                        ) : null}
                        {row.status !== "completed" && row.status !== "cancelled" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="danger"
                            onClick={() => void updateAppointmentStatus(row, "cancelled")}
                            disabled={processingAppointmentId === row.id}
                          >
                            <XCircle size={13} /> Cancelar
                          </Button>
                        ) : null}
                        {row.status === "completed" || row.status === "cancelled" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => void updateAppointmentStatus(row, "scheduled")}
                            disabled={processingAppointmentId === row.id}
                          >
                            <Clock3 size={13} /> Reabrir
                          </Button>
                        ) : null}
                        {row.status === "completed" && row.appointment_type === "consultation" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => openFollowUpDraft(row)}
                          >
                            <Plus size={13} /> Retorno
                          </Button>
                        ) : null}
                      </>
                    ) : (
                      <span className={styles.muted}>Sem ação</span>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant={selectedAppointmentId === row.id ? "secondary" : "ghost"}
                      onClick={() => setSelectedAppointmentId(row.id)}
                    >
                      Histórico
                    </Button>
                  </div>
                )
              }
            ]}
          />
      </CollapsibleCardSection>

      <CollapsibleCardSection
        title="Prontuário e rastreabilidade"
        description={
          selectedAppointment
            ? `Histórico clínico e de status do atendimento de ${firstRelationItem(selectedAppointment.pets)?.name ?? "pet"}.`
            : "Selecione um atendimento para visualizar prontuário e histórico."
        }
        storageKey="atendimentos.prontuario"
      >
          <form className={styles.clinicalForm} onSubmit={handleCreateClinicalNote}>
            <Select
              id="clinical-note-type"
              label="Tipo de anotação"
              helpText="Categoria para facilitar leitura e continuidade clínica."
              value={clinicalNoteType}
              onChange={(event) => setClinicalNoteType(event.target.value)}
              options={[
                { value: "evolution", label: "Evolução" },
                { value: "anamnesis", label: "Anamnese" },
                { value: "diagnosis", label: "Diagnóstico" },
                { value: "prescription", label: "Prescrição" },
                { value: "guidance", label: "Orientação" }
              ]}
            />
            <Textarea
              id="clinical-note-text"
              label="Registro clínico"
              helpText="Anote achados, conduta, prescrição e próximos passos."
              value={clinicalNoteText}
              onChange={(event) => setClinicalNoteText(event.target.value)}
              rows={3}
              required
            />
            <div className={styles.formActions}>
              <Button type="submit" disabled={!canWriteAgenda || !selectedAppointmentId}>
                <FileText size={15} /> Registrar no prontuário
              </Button>
            </div>
          </form>

          <DataTable
            data={clinicalNotes}
            totalLabel={`${clinicalNotes.length} nota(s) clínica(s) listada(s)`}
            emptyMessage={
              notesLoading
                ? "Carregando prontuário..."
                : "Sem registros clínicos para o atendimento selecionado."
            }
            columns={[
              {
                key: "created_at",
                header: "Quando",
                render: (row) => toDateTimeLabel(row.created_at)
              },
              {
                key: "note_type",
                header: "Tipo",
                render: (row) => clinicalNoteTypeLabel(row.note_type)
              },
              {
                key: "note",
                header: "Descrição",
                render: (row) => row.note
              },
              {
                key: "created_by",
                header: "Responsável",
                render: (row) => shortUserId(row.created_by)
              }
            ]}
          />

          <DataTable
            data={statusHistory}
            totalLabel={`${statusHistory.length} evento(s) listado(s)`}
            emptyMessage={
              historyLoading
                ? "Carregando histórico..."
                : "Sem eventos de rastreabilidade para o atendimento selecionado."
            }
            columns={[
              {
                key: "changed_at",
                header: "Quando",
                render: (row) => toDateTimeLabel(row.changed_at)
              },
              {
                key: "to_status",
                header: "Transição",
                render: (row) => `${statusLabel(row.from_status)} -> ${statusLabel(row.to_status)}`
              },
              {
                key: "reason",
                header: "Motivo",
                render: (row) => row.reason ?? "-"
              },
              {
                key: "changed_by",
                header: "Responsável",
                render: (row) => shortUserId(row.changed_by)
              }
            ]}
          />
      </CollapsibleCardSection>
    </div>
  );
}


