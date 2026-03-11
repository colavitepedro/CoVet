"use client";

import { Plus, RefreshCw } from "lucide-react";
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
import {
  createProfessionalNameMap,
  formatProfessionalName,
  listClinicProfessionals,
  type ClinicProfessional
} from "@/lib/professionals";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./internacao.module.css";

type SupabaseRelation<T> = T | T[] | null;
type AppointmentType = "consultation" | "vaccine" | "exam" | "surgery" | "grooming";
type AppointmentStatus = "scheduled" | "in_progress" | "completed" | "cancelled";

interface AppointmentRow {
  id: string;
  customer_id: string;
  pet_id: string;
  professional_id: string | null;
  appointment_type: AppointmentType;
  scheduled_start: string;
  scheduled_end: string;
  status: AppointmentStatus;
  notes: string | null;
  customers: SupabaseRelation<{ full_name: string }>;
  pets: SupabaseRelation<{ name: string }>;
}

interface ClinicalNoteRow {
  id: string;
  appointment_id: string;
  note_type: string;
  note: string;
  is_private: boolean;
  created_at: string;
}

interface AppointmentSummary extends AppointmentRow {
  noteCount: number;
  latestNote: ClinicalNoteRow | null;
}

interface InternacaoPanelProps {
  clinicId: string;
  clinicName: string;
  currentUserId: string;
  canWriteAgenda: boolean;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function formatDateTime(value: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(parsed);
}

function formatTypeLabel(value: AppointmentType) {
  if (value === "consultation") return "Consulta";
  if (value === "vaccine") return "Vacina";
  if (value === "exam") return "Exame";
  if (value === "surgery") return "Cirurgia";
  return "Banho e tosa";
}

function formatStatusLabel(value: AppointmentStatus) {
  if (value === "scheduled") return "Previsto";
  if (value === "in_progress") return "Internado";
  if (value === "completed") return "Alta";
  return "Cancelado";
}

function statusVariant(value: AppointmentStatus) {
  if (value === "scheduled") return "blue";
  if (value === "in_progress") return "orange";
  if (value === "completed") return "green";
  return "red";
}

function shortProfessional(value: string | null) {
  if (!value) return "Sem profissional";
  return `Prof. ${value.slice(0, 8)}`;
}

function buildWindowStart(dateWindow: "today" | "week" | "month") {
  const now = new Date();
  if (dateWindow === "today") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  if (dateWindow === "week") {
    const start = new Date(now);
    start.setDate(start.getDate() - 7);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  const start = new Date(now);
  start.setMonth(start.getMonth() - 1);
  start.setHours(0, 0, 0, 0);
  return start;
}

function noteTypeLabel(value: string) {
  if (value === "medication") return "Medicação";
  if (value === "observation") return "Observação";
  if (value === "discharge") return "Alta";
  return "Evolução";
}

export function InternacaoPanel({
  clinicId,
  clinicName,
  currentUserId,
  canWriteAgenda
}: InternacaoPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [professionals, setProfessionals] = useState<ClinicProfessional[]>([]);
  const [clinicalNotes, setClinicalNotes] = useState<ClinicalNoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [dateWindow, setDateWindow] = useState<"today" | "week" | "month">("week");

  const [noteAppointmentId, setNoteAppointmentId] = useState("");
  const [noteAppointmentLabel, setNoteAppointmentLabel] = useState("");
  const [noteType, setNoteType] = useState("evolution");
  const [noteVisibility, setNoteVisibility] = useState("team");
  const [noteText, setNoteText] = useState("");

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

      const start = buildWindowStart(dateWindow);

      const appointmentsPromise = supabase
        .from("appointments")
        .select(
          "id, customer_id, pet_id, professional_id, appointment_type, scheduled_start, scheduled_end, status, notes, customers(full_name), pets!appointments_pet_clinic_fk(name)"
        )
        .eq("clinic_id", clinicId)
        .gte("scheduled_start", start.toISOString())
        .order("scheduled_start", { ascending: false })
        .limit(1200);

      const notesPromise = supabase
        .from("appointment_clinical_notes")
        .select("id, appointment_id, note_type, note, is_private, created_at")
        .eq("clinic_id", clinicId)
        .gte("created_at", start.toISOString())
        .order("created_at", { ascending: false })
        .limit(2500);

      const professionalsPromise = listClinicProfessionals(supabase, clinicId);

      const [appointmentsResult, notesResult, professionalRows] = await Promise.all([
        appointmentsPromise,
        notesPromise,
        professionalsPromise
      ]);

      if (appointmentsResult.error || notesResult.error) {
        setErrorMessage("Não foi possível carregar os dados de internação.");
      }

      setAppointments((appointmentsResult.data ?? []) as AppointmentRow[]);
      setProfessionals(professionalRows);
      setClinicalNotes((notesResult.data ?? []) as ClinicalNoteRow[]);
      setLoading(false);
      setRefreshing(false);
    },
    [clinicId, dateWindow, supabase]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const professionalNameMap = useMemo(() => createProfessionalNameMap(professionals), [professionals]);

  const notesByAppointment = useMemo(() => {
    const map = new Map<string, ClinicalNoteRow[]>();
    for (const note of clinicalNotes) {
      const list = map.get(note.appointment_id) ?? [];
      list.push(note);
      map.set(note.appointment_id, list);
    }
    return map;
  }, [clinicalNotes]);

  const enrichedAppointments = useMemo<AppointmentSummary[]>(() => {
    return appointments.map((item) => {
      const list = notesByAppointment.get(item.id) ?? [];
      return {
        ...item,
        noteCount: list.length,
        latestNote: list[0] ?? null
      };
    });
  }, [appointments, notesByAppointment]);

  const filteredAppointments = useMemo(() => {
    const normalizedTerm = searchTerm.trim().toLowerCase();
    return enrichedAppointments.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (typeFilter !== "all" && item.appointment_type !== typeFilter) return false;
      if (!normalizedTerm) return true;

      const customer = firstRelationItem(item.customers)?.full_name ?? "";
      const pet = firstRelationItem(item.pets)?.name ?? "";
      const latestNote = item.latestNote?.note ?? "";
      const professional = formatProfessionalName(item.professional_id, professionalNameMap);
      const haystack = [customer, pet, professional, latestNote, item.notes ?? ""].join(" ").toLowerCase();
      return haystack.includes(normalizedTerm);
    });
  }, [enrichedAppointments, professionalNameMap, searchTerm, statusFilter, typeFilter]);

  const kpis = useMemo(() => {
    const active = enrichedAppointments.filter((item) => item.status === "in_progress").length;
    const preOp = enrichedAppointments.filter(
      (item) => item.status === "scheduled" && item.appointment_type === "surgery"
    ).length;
    const discharge = enrichedAppointments.filter((item) => item.status === "completed").length;
    const withNotes = enrichedAppointments.filter((item) => item.noteCount > 0).length;
    return { active, preOp, discharge, withNotes };
  }, [enrichedAppointments]);

  const appointmentOptions = useMemo(() => {
    return enrichedAppointments
      .filter((item) => item.status === "scheduled" || item.status === "in_progress")
      .slice(0, 200)
      .map((item) => {
        const pet = firstRelationItem(item.pets)?.name ?? "Pet";
        const tutor = firstRelationItem(item.customers)?.full_name ?? "Tutor";
        return {
          value: item.id,
          label: `${pet} - ${tutor} (${formatDateTime(item.scheduled_start)})`
        };
      });
  }, [enrichedAppointments]);

  useEffect(() => {
    if (!noteAppointmentId) {
      if (noteAppointmentLabel) setNoteAppointmentLabel("");
      return;
    }
    const selected = appointmentOptions.find((item) => item.value === noteAppointmentId);
    if (selected && selected.label !== noteAppointmentLabel) {
      setNoteAppointmentLabel(selected.label);
    }
  }, [appointmentOptions, noteAppointmentId, noteAppointmentLabel]);

  async function handleCreateClinicalNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!canWriteAgenda) {
      setErrorMessage("Seu perfil não possui permissão para evolução clínica.");
      return;
    }

    if (!supabase) return;

    const normalizedNote = noteText.trim();
    if (!noteAppointmentId) {
      setErrorMessage("Selecione um atendimento para registrar a evolução.");
      return;
    }
    if (normalizedNote.length < 3) {
      setErrorMessage("A evolução deve ter pelo menos 3 caracteres.");
      return;
    }

    setSavingNote(true);
    const { error } = await supabase.from("appointment_clinical_notes").insert({
      clinic_id: clinicId,
      appointment_id: noteAppointmentId,
      note_type: noteType,
      note: normalizedNote,
      is_private: noteVisibility === "private",
      created_by: currentUserId
    });
    setSavingNote(false);

    if (error) {
      setErrorMessage("Não foi possível salvar a evolução clínica.");
      return;
    }

    setNoteAppointmentId("");
    setNoteAppointmentLabel("");
    setNoteType("evolution");
    setNoteVisibility("team");
    setNoteText("");
    setSuccessMessage("Evolução clínica registrada com sucesso.");
    await loadData(true);
  }

  async function updateAppointmentStatus(
    appointment: AppointmentSummary,
    nextStatus: "in_progress" | "completed"
  ) {
    if (!canWriteAgenda || !supabase) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setProcessingId(appointment.id);

    const { error } = await supabase
      .from("appointments")
      .update({ status: nextStatus })
      .eq("clinic_id", clinicId)
      .eq("id", appointment.id);

    setProcessingId(null);

    if (error) {
      setErrorMessage("Não foi possível atualizar o status de internação.");
      return;
    }

    setSuccessMessage("Status de internação atualizado.");
    await loadData(true);
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Operação", "Internação"]}
        title="Internação e observação"
        description={`Acompanhamento de pacientes em monitoramento clínico na ${clinicName}.`}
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
          <p className={styles.kpiLabel}>Internados agora</p>
          <p className={styles.kpiValue}>{kpis.active}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Pré-operatório</p>
          <p className={styles.kpiValue}>{kpis.preOp}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Altas no período</p>
          <p className={styles.kpiValue}>{kpis.discharge}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Com evolução clínica</p>
          <p className={styles.kpiValue}>{kpis.withNotes}</p>
        </article>
      </section>

      <Card>
        <CardHeader
          title="Nova evolução clínica"
          description="Registre conduta, medicação e observações da internação."
        />
        <CardBody>
          <form className={styles.formGrid} onSubmit={handleCreateClinicalNote}>
            <AutocompleteSelect
              id="internacao-appointment"
              label="Paciente em acompanhamento"
              helpText="Selecione um atendimento previsto ou em andamento."
              value={noteAppointmentId}
              selectedLabel={noteAppointmentLabel}
              onSelectedLabelChange={setNoteAppointmentLabel}
              onChange={setNoteAppointmentId}
              options={appointmentOptions}
              placeholder="Digite pet, tutor ou data"
              noResultsText="Nenhum atendimento elegível encontrado"
              required
            />
            <Select
              id="internacao-note-type"
              label="Tipo da nota"
              helpText="Classifique para facilitar auditoria e rastreabilidade."
              value={noteType}
              onChange={(event) => setNoteType(event.target.value)}
              options={[
                { value: "evolution", label: "Evolução" },
                { value: "medication", label: "Medicação" },
                { value: "observation", label: "Observação" },
                { value: "discharge", label: "Alta" }
              ]}
            />
            <Select
              id="internacao-note-visibility"
              label="Visibilidade"
              helpText="Notas privadas aparecem somente para equipe autorizada."
              value={noteVisibility}
              onChange={(event) => setNoteVisibility(event.target.value)}
              options={[
                { value: "team", label: "Equipe da clínica" },
                { value: "private", label: "Privada" }
              ]}
            />
            <Textarea
              id="internacao-note"
              label="Evolução"
              helpText="Inclua conduta, medicação e resposta clínica."
              value={noteText}
              onChange={(event) => setNoteText(event.target.value)}
              rows={4}
              required
            />
            <div className={styles.formActions}>
              <Button type="submit" disabled={!canWriteAgenda || savingNote || loading}>
                <Plus size={15} /> Registrar evolução
              </Button>
              {!canWriteAgenda ? (
                <span className={styles.muted}>Sem permissão `agenda.write`</span>
              ) : null}
            </div>
          </form>
        </CardBody>
      </Card>

      <CollapsibleCardSection
        title="Pacientes em internação"
        description="Painel de acompanhamento por status, tipo e conduta recente."
        storageKey="internacao.pacientes"
      >
          <div className={styles.filtersGrid}>
            <Input
              id="internacao-search"
              label="Buscar paciente"
              helpText="Filtre por tutor, pet, observação ou evolução clínica."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Tutor, pet, observação ou evolução"
            />
            <Select
              id="internacao-window"
              label="Período"
              helpText="Define a janela de monitoramento carregada."
              value={dateWindow}
              onChange={(event) =>
                setDateWindow(event.target.value as "today" | "week" | "month")
              }
              options={[
                { value: "today", label: "Hoje" },
                { value: "week", label: "Últimos 7 dias" },
                { value: "month", label: "Últimos 30 dias" }
              ]}
            />
            <Select
              id="internacao-status"
              label="Status"
              helpText="Filtre por etapa do fluxo de internação."
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { value: "all", label: "Todos" },
                { value: "scheduled", label: "Previsto" },
                { value: "in_progress", label: "Internado" },
                { value: "completed", label: "Alta" },
                { value: "cancelled", label: "Cancelado" }
              ]}
            />
            <Select
              id="internacao-type"
              label="Tipo de atendimento"
              helpText="Ajuda a separar internação clínica, cirúrgica e apoio."
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              options={[
                { value: "all", label: "Todos os tipos" },
                { value: "consultation", label: "Consulta" },
                { value: "surgery", label: "Cirurgia" },
                { value: "exam", label: "Exame" },
                { value: "vaccine", label: "Vacina" },
                { value: "grooming", label: "Banho e tosa" }
              ]}
            />
          </div>

          <DataTable
            data={filteredAppointments}
            totalLabel={`${filteredAppointments.length} paciente(s) listado(s)`}
            emptyMessage={
              loading
                ? "Carregando internações..."
                : "Nenhum paciente encontrado para os filtros aplicados."
            }
            columns={[
              {
                key: "pet_id",
                header: "Paciente",
                render: (row) => {
                  const pet = firstRelationItem(row.pets)?.name ?? "Pet não identificado";
                  const tutor =
                    firstRelationItem(row.customers)?.full_name ?? "Tutor não identificado";
                  return (
                    <div className={styles.entityCell}>
                      <strong>{pet}</strong>
                      <span>{tutor}</span>
                    </div>
                  );
                }
              },
              {
                key: "scheduled_start",
                header: "Janela clínica",
                render: (row) => (
                  <div className={styles.entityCell}>
                    <strong>{formatDateTime(row.scheduled_start)}</strong>
                    <span>Fim: {formatDateTime(row.scheduled_end)}</span>
                  </div>
                )
              },
              {
                key: "appointment_type",
                header: "Tipo",
                render: (row) => (
                  <div className={styles.entityCell}>
                    <strong>{formatTypeLabel(row.appointment_type)}</strong>
                  <span>{formatProfessionalName(row.professional_id, professionalNameMap)}</span>
                  </div>
                )
              },
              {
                key: "status",
                header: "Status",
                render: (row) => (
                  <Badge variant={statusVariant(row.status)}>{formatStatusLabel(row.status)}</Badge>
                )
              },
              {
                key: "id",
                header: "Evolucao",
                render: (row) => (
                  <div className={styles.entityCell}>
                    <strong>{row.noteCount} nota(s)</strong>
                    <span>
                      {row.latestNote
                        ? `${noteTypeLabel(row.latestNote.note_type)} - ${formatDateTime(
                            row.latestNote.created_at
                          )}`
                        : "Sem evolução registrada"}
                    </span>
                  </div>
                )
              },
              {
                key: "customer_id",
                header: "Ações",
                render: (row) => (
                  <div className={styles.actionsInline}>
                    {canWriteAgenda ? (
                      <>
                        {row.status === "scheduled" ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void updateAppointmentStatus(row, "in_progress")}
                            disabled={processingId === row.id}
                          >
                            Internar
                          </Button>
                        ) : null}
                        {row.status === "in_progress" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => void updateAppointmentStatus(row, "completed")}
                            disabled={processingId === row.id}
                          >
                            Dar alta
                          </Button>
                        ) : null}
                        {row.status !== "scheduled" && row.status !== "in_progress" ? (
                          <span className={styles.muted}>Sem ação disponível</span>
                        ) : null}
                      </>
                    ) : (
                      <span className={styles.muted}>Sem permissão</span>
                    )}
                  </div>
                )
              }
            ]}
          />
      </CollapsibleCardSection>
    </div>
  );
}
