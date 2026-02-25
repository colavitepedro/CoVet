"use client";

import { FileText, Plus, Printer } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  Dropdown,
  Modal,
  Select,
  Tabs
} from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { AgendaAppointment, AgendaStatus, agendaAppointments } from "@/data/mocks/agenda";
import styles from "./agenda.module.css";

type ViewMode = "colunas" | "lista";
type PrintMode = "resumido" | "completo";
type DataOrigin = "supabase" | "mock";

const statusColor: Record<AgendaStatus, "blue" | "orange" | "green" | "gray" | "red"> = {
  confirmado: "blue",
  aguardando: "orange",
  em_atendimento: "green",
  concluido: "gray",
  cancelado: "red"
};

const statusLabel: Record<AgendaStatus, string> = {
  confirmado: "Confirmado",
  aguardando: "Aguardando",
  em_atendimento: "Em atendimento",
  concluido: "Concluido",
  cancelado: "Cancelado"
};

const queueFromType: Record<string, string> = {
  consultation: "Consultorio 1",
  vaccine: "Consultorio 2",
  exam: "Consultorio 3",
  surgery: "Procedimentos",
  grooming: "Banho e Tosa"
};

const typeFromDb: Record<string, AgendaAppointment["type"]> = {
  consultation: "consulta",
  vaccine: "vacina",
  exam: "exame",
  surgery: "consulta",
  grooming: "banho_tosa"
};

const statusFromDb: Record<string, AgendaStatus> = {
  scheduled: "confirmado",
  in_progress: "em_atendimento",
  completed: "concluido",
  cancelled: "cancelado"
};

function cardToneByStatus(status: AgendaStatus) {
  if (status === "confirmado") return styles.cardBlue;
  if (status === "aguardando") return styles.cardOrange;
  if (status === "em_atendimento") return styles.cardGreen;
  if (status === "concluido") return styles.cardGray;
  return styles.cardRed;
}

function formatTime(value: string | null) {
  if (!value) return "--:--";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--:--";
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}

function normalizeText(value: string) {
  return value.replace(/_/g, "/");
}

type SupabaseRelation<T> = T | T[] | null;

interface SupabaseAgendaRow {
  id: string;
  appointment_type: string;
  status: string;
  scheduled_start: string;
  scheduled_end: string;
  professional_id: string | null;
  pets: SupabaseRelation<{ name: string }>;
  customers: SupabaseRelation<{ full_name: string }>;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value;
}

function mapAppointmentFromSupabase(raw: {
  id: string;
  appointment_type: string;
  status: string;
  scheduled_start: string;
  scheduled_end: string;
  professional_id: string | null;
  pets: SupabaseRelation<{ name: string }>;
  customers: SupabaseRelation<{ full_name: string }>;
}): AgendaAppointment {
  const type = typeFromDb[raw.appointment_type] ?? "consulta";
  const status = statusFromDb[raw.status] ?? "confirmado";
  const pet = firstRelationItem(raw.pets);
  const customer = firstRelationItem(raw.customers);

  return {
    id: raw.id,
    pet: pet?.name ?? "Pet sem nome",
    tutor: customer?.full_name ?? "Tutor nao identificado",
    professional: raw.professional_id ? `Profissional ${raw.professional_id.slice(0, 8)}` : "Sem profissional",
    queue: queueFromType[raw.appointment_type] ?? "Agenda Geral",
    type,
    status,
    start: formatTime(raw.scheduled_start),
    end: formatTime(raw.scheduled_end)
  };
}

export default function AgendaPage() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [viewMode, setViewMode] = useState<ViewMode>("colunas");
  const [queueFilter, setQueueFilter] = useState("Todos");
  const [professionalFilter, setProfessionalFilter] = useState("Todos");
  const [typeFilter, setTypeFilter] = useState("todos");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [dateFilter, setDateFilter] = useState("hoje");
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printMode, setPrintMode] = useState<PrintMode>("resumido");
  const [printWithAddress, setPrintWithAddress] = useState(true);
  const [appointments, setAppointments] = useState<AgendaAppointment[]>(agendaAppointments);
  const [dataOrigin, setDataOrigin] = useState<DataOrigin>("mock");
  const [syncMessage, setSyncMessage] = useState("Dados mock em uso.");

  useEffect(() => {
    let alive = true;

    async function loadFromSupabase() {
      if (!supabase) {
        setDataOrigin("mock");
        setSyncMessage("Supabase nao configurado. Dados mock em uso.");
        return;
      }

      const {
        data: { user },
        error: userError
      } = await supabase.auth.getUser();

      if (!alive) return;

      if (userError || !user) {
        setDataOrigin("mock");
        setSyncMessage("Sem sessao ativa no Supabase. Dados mock em uso.");
        return;
      }

      const { data: membership, error: membershipError } = await supabase
        .from("clinic_memberships")
        .select("clinic_id")
        .eq("user_id", user.id)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();

      if (!alive) return;

      if (membershipError || !membership?.clinic_id) {
        setDataOrigin("mock");
        setSyncMessage("Usuario sem membership ativo. Dados mock em uso.");
        return;
      }

      const { data, error } = await supabase
        .from("appointments")
        .select(
          "id, appointment_type, status, scheduled_start, scheduled_end, professional_id, pets(name), customers(full_name)"
        )
        .eq("clinic_id", membership.clinic_id)
        .order("scheduled_start", { ascending: true })
        .limit(250);

      if (!alive) return;

      if (error) {
        setDataOrigin("mock");
        setSyncMessage("Falha ao carregar agenda via Supabase. Dados mock em uso.");
        return;
      }

      const mapped = (data ?? []).map((row) =>
        mapAppointmentFromSupabase(row as unknown as SupabaseAgendaRow)
      );

      setAppointments(mapped);
      setDataOrigin("supabase");
      setSyncMessage("Agenda carregada a partir do Supabase.");
    }

    void loadFromSupabase();

    return () => {
      alive = false;
    };
  }, [supabase]);

  const queueOptions = useMemo(() => {
    const dynamic = Array.from(new Set(appointments.map((appointment) => appointment.queue)));
    return ["Todos", ...dynamic];
  }, [appointments]);

  const professionalOptions = useMemo(() => {
    const dynamic = Array.from(
      new Set(appointments.map((appointment) => appointment.professional))
    );
    return ["Todos", ...dynamic];
  }, [appointments]);

  const filtered = useMemo(() => {
    return appointments.filter((appointment) => {
      const queueMatch = queueFilter === "Todos" || appointment.queue === queueFilter;
      const professionalMatch =
        professionalFilter === "Todos" || appointment.professional === professionalFilter;
      const typeMatch = typeFilter === "todos" || appointment.type === typeFilter;
      const statusMatch = statusFilter === "todos" || appointment.status === statusFilter;
      return queueMatch && professionalMatch && typeMatch && statusMatch;
    });
  }, [appointments, professionalFilter, queueFilter, statusFilter, typeFilter]);

  const groupedByQueue = useMemo(() => {
    const queues = queueOptions.filter((queue) => queue !== "Todos");
    return queues.map((queue) => ({
      queue,
      items: filtered.filter((item) => item.queue === queue)
    }));
  }, [filtered, queueOptions]);

  const printItems = useMemo(
    () => [
      {
        id: "resumo",
        label: "Relatorio resumido",
        onSelect: () => {
          setPrintMode("resumido");
          setPrintModalOpen(true);
        }
      },
      {
        id: "completo",
        label: "Relatorio completo",
        onSelect: () => {
          setPrintMode("completo");
          setPrintModalOpen(true);
        }
      }
    ],
    []
  );

  function getQuickActions(status: AgendaStatus) {
    if (status === "confirmado") return ["Check-in", "Iniciar", "Remarcar", "Cancelar"];
    if (status === "aguardando") return ["Iniciar", "Remarcar", "Cancelar"];
    if (status === "em_atendimento") return ["Concluir", "Remarcar", "Cancelar"];
    if (status === "concluido") return ["Reabrir", "Imprimir"];
    return ["Reagendar"];
  }

  function renderAppointmentCard(appointment: AgendaAppointment) {
    return (
      <article
        key={appointment.id}
        className={`${styles.appointmentCard} ${cardToneByStatus(appointment.status)}`}
      >
        <div className={styles.cardTop}>
          <strong>{appointment.pet}</strong>
          <Badge variant={statusColor[appointment.status]}>
            {statusLabel[appointment.status]}
          </Badge>
        </div>
        <div className={styles.cardMeta}>
          <span>{appointment.start}</span>
          <span>ate</span>
          <span>{appointment.end}</span>
          <span>|</span>
          <span>{normalizeText(appointment.type)}</span>
        </div>
        <div className={styles.cardMeta}>
          <span>Tutor: {appointment.tutor}</span>
          <span>|</span>
          <span>{appointment.professional}</span>
        </div>
        <div className={styles.cardActions}>
          {getQuickActions(appointment.status).map((action) => (
            <Button key={action} type="button" variant="ghost" size="sm">
              {action}
            </Button>
          ))}
        </div>
      </article>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Operacao", "Agenda"]}
        title="Agenda Operacional"
        description="Controle por fila, profissional e status com acoes rapidas de atendimento."
        actions={
          <>
            <Dropdown
              trigger={
                <span className="ui-button secondary">
                  <Printer size={15} /> Imprimir/Relatorios
                </span>
              }
              items={printItems}
            />
            <Button type="button">
              <Plus size={15} /> Novo Agendamento
            </Button>
          </>
        }
      />

      <Card className={styles.filtersCard}>
        <CardHeader
          title="Filtros da agenda"
          description="Aplique filtros para operacao por data, fila, profissional e tipo."
        />
        <CardBody>
          <div className={styles.filtersGrid}>
            <Select
              id="agenda-data"
              label="Periodo"
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value)}
              options={[
                { value: "hoje", label: "Hoje" },
                { value: "amanha", label: "Amanha" },
                { value: "semana", label: "Semana" }
              ]}
            />
            <Select
              id="agenda-fila"
              label="Fila / Sala"
              value={queueFilter}
              onChange={(event) => setQueueFilter(event.target.value)}
              options={queueOptions.map((queue) => ({ value: queue, label: queue }))}
            />
            <Select
              id="agenda-profissional"
              label="Profissional"
              value={professionalFilter}
              onChange={(event) => setProfessionalFilter(event.target.value)}
              options={professionalOptions.map((professional) => ({
                value: professional,
                label: professional
              }))}
            />
            <Select
              id="agenda-tipo"
              label="Tipo"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              options={[
                { value: "todos", label: "Todos" },
                { value: "consulta", label: "Consulta" },
                { value: "banho_tosa", label: "Banho e tosa" },
                { value: "vacina", label: "Vacina" },
                { value: "exame", label: "Exame" }
              ]}
            />
            <Select
              id="agenda-status"
              label="Status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { value: "todos", label: "Todos" },
                { value: "confirmado", label: "Confirmado" },
                { value: "aguardando", label: "Aguardando" },
                { value: "em_atendimento", label: "Em atendimento" },
                { value: "concluido", label: "Concluido" },
                { value: "cancelado", label: "Cancelado" }
              ]}
            />
          </div>
        </CardBody>
      </Card>

      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <Tabs
            value={viewMode}
            onChange={(value) => setViewMode(value as ViewMode)}
            options={[
              { value: "colunas", label: "Visao em colunas" },
              { value: "lista", label: "Visao lista" }
            ]}
          />
          <Badge variant="blue">{filtered.length} agendamentos</Badge>
          <Badge variant={dataOrigin === "supabase" ? "green" : "gray"}>{syncMessage}</Badge>
        </div>
        <Button type="button" variant="secondary">
          <FileText size={15} /> Gerar resumo operacional
        </Button>
      </div>

      {viewMode === "colunas" ? (
        <section className={styles.board}>
          {groupedByQueue.map((column) => (
            <article key={column.queue} className={styles.column}>
              <header className={styles.columnHeader}>
                <span>{column.queue}</span>
                <Badge variant="gray">{column.items.length}</Badge>
              </header>
              <div className={styles.columnBody}>
                {column.items.length === 0 ? (
                  <p className={styles.cardMeta}>Sem agendamentos para esta fila.</p>
                ) : (
                  column.items.map(renderAppointmentCard)
                )}
              </div>
            </article>
          ))}
        </section>
      ) : (
        <div className={styles.listView}>
          <DataTable
            data={filtered}
            totalLabel={`${filtered.length} registros`}
            columns={[
              {
                key: "start",
                header: "Horario",
                render: (row) => `${row.start} - ${row.end}`
              },
              { key: "pet", header: "Pet" },
              { key: "tutor", header: "Tutor" },
              { key: "professional", header: "Profissional" },
              { key: "queue", header: "Fila" },
              {
                key: "status",
                header: "Status",
                render: (row) => (
                  <Badge variant={statusColor[row.status as AgendaStatus]}>
                    {statusLabel[row.status as AgendaStatus]}
                  </Badge>
                )
              },
              {
                key: "id",
                header: "Acoes",
                render: (row) => (
                  <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                    {getQuickActions(row.status as AgendaStatus).map((action) => (
                      <Button key={action} type="button" variant="ghost" size="sm">
                        {action}
                      </Button>
                    ))}
                  </div>
                )
              }
            ]}
          />
        </div>
      )}

      <Modal
        open={printModalOpen}
        title="Imprimir relatorio da agenda"
        onClose={() => setPrintModalOpen(false)}
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setPrintModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => setPrintModalOpen(false)}>
              Imprimir agora
            </Button>
          </>
        }
      >
        <div className={styles.printOptions}>
          <Select
            id="print-mode"
            label="Modelo"
            value={printMode}
            onChange={(event) => setPrintMode(event.target.value as PrintMode)}
            options={[
              { value: "resumido", label: "Resumido" },
              { value: "completo", label: "Completo" }
            ]}
          />
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={printWithAddress}
              onChange={(event) => setPrintWithAddress(event.target.checked)}
            />
            Incluir endereco dos clientes
          </label>
          <p style={{ fontSize: 12, color: "var(--color-text-muted)" }}>
            Saida configurada: {printMode === "resumido" ? "Resumo operacional" : "Relatorio completo"}{" "}
            {printWithAddress ? "com endereco" : "sem endereco"}.
          </p>
        </div>
      </Modal>
    </div>
  );
}
