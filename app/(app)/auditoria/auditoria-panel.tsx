"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FileSearch, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CollapsibleCardSection,
  DataTable,
  Input,
  Select,
} from "@/components/ui";
import {
  createClinicUserDirectoryMap,
  formatClinicUserName,
  listClinicUserDirectory,
  type ClinicUserDirectoryEntry
} from "@/lib/clinic-users";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./auditoria.module.css";

interface AuditEventRow {
  id: string;
  event_type: string;
  entity_type: string;
  entity_id: string | null;
  actor_user_id: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}

interface AuditoriaPanelProps {
  clinicId: string;
  clinicName: string;
}

type DetailItem = {
  label: string;
  value: string;
};

const eventLabels: Record<string, string> = {
  "quote.created": "Orçamento criado",
  "quote.updated": "Orçamento atualizado",
  "quote.deleted": "Orçamento removido",
  "quote.status_changed": "Status do orçamento alterado",
  "quote_item.created": "Item adicionado",
  "quote_item.updated": "Item do orçamento atualizado",
  "quote_item.deleted": "Item removido",
  "quote_share.created": "Envio de orçamento registrado",
  "quote_share.updated": "Envio de orçamento atualizado",
  "quote_share.deleted": "Envio de orçamento removido",
  "catalog_item.created": "Item de catálogo criado",
  "catalog_item.updated": "Item de catálogo atualizado",
  "catalog_item.deleted": "Item de catálogo removido",
  "catalog_item.status_changed": "Status do catálogo alterado",
  "membership.created": "Membro adicionado",
  "membership.updated": "Membro atualizado",
  "membership.deleted": "Membro removido",
  "membership.status_changed": "Status do membro alterado",
  "membership.role_changed": "Permissão do membro alterada",
  "permissions.role_permission_changed": "Permissão do papel alterada",
  "exam.created": "Exame criado",
  "exam.status_changed": "Status do exame alterado",
  "vaccination.created": "Vacina registrada",
  "vaccination.status_changed": "Status da vacina alterado",
  "loyalty.adjustment_created": "Crédito manual de fidelidade",
};

const entityLabels: Record<string, string> = {
  quotes: "Orçamento",
  quote_items: "Item do orçamento",
  quote_shares: "Envio de orçamento",
  clinic_memberships: "Membro",
  catalog_items: "Item de catálogo",
  exam_order: "Exame",
  vaccination: "Vacina",
  appointment_clinical_notes: "Nota clínica",
  permissions: "Permissões",
  loyalty_ledger: "Fidelidade",
};

const statusLabels: Record<string, string> = {
  draft: "Rascunho",
  sent: "Enviado",
  approved: "Aprovado",
  rejected: "Rejeitado",
  converted: "Convertido",
  scheduled: "Agendado",
  in_progress: "Em andamento",
  completed: "Concluído",
  cancelled: "Cancelado",
  overdue: "Atrasado",
  requested: "Solicitado",
  processing: "Em processamento",
  collected: "Coletado",
  active: "Ativo",
  invited: "Convidado",
  revoked: "Revogado",
};

const channelLabels: Record<string, string> = {
  whatsapp: "WhatsApp",
  email: "E-mail",
};

const itemTypeLabels: Record<string, string> = {
  product: "Produto",
  service: "Serviço",
  package: "Pacote",
  vaccine: "Vacina",
  reward: "Recompensa",
  grooming: "Banho e tosa",
};

const payloadKeyLabels: Record<string, string> = {
  quote_number: "Orçamento",
  status_from: "De",
  status_to: "Para",
  from_status: "De",
  to_status: "Para",
  status: "Status",
  total: "Total",
  quantity: "Qtde",
  unit_price: "Unitário",
  item_discount: "Desconto",
  line_total: "Total item",
  channel: "Canal",
  delivery_status: "Entrega",
  recipient_masked: "Destino",
  name: "Nome",
  kind: "Tipo",
  is_active: "Ativo",
  sale_price: "Venda",
  current_stock: "Estoque",
  exam_name: "Exame",
  vaccine_name: "Vacina",
  dose: "Dose",
  points_delta: "Pontos",
  reason: "Motivo",
  balance_after: "Saldo após",
  changed_fields: "Campos",
};

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(parsed);
}

function formatCurrency(value: unknown) {
  const numeric = Number(value);
  if (Number.isNaN(numeric)) return null;

  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(numeric);
}

function humanizeCode(value: string) {
  return value
    .replace(/[._]/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatEventLabel(value: string) {
  return eventLabels[value] ?? humanizeCode(value);
}

function formatEntityLabel(value: string) {
  return entityLabels[value] ?? humanizeCode(value);
}

function formatStatus(value: unknown) {
  if (typeof value !== "string") return null;
  return statusLabels[value] ?? humanizeCode(value);
}

function formatChannel(value: unknown) {
  if (typeof value !== "string") return null;
  return channelLabels[value] ?? humanizeCode(value);
}

function formatItemType(value: unknown) {
  if (typeof value !== "string") return null;
  return itemTypeLabels[value] ?? humanizeCode(value);
}

function shortenId(value: string | null | undefined) {
  if (!value) return "-";
  if (value.length <= 14) return value;
  return `${value.slice(0, 8)}...${value.slice(-4)}`;
}

function formatActor(
  value: string | null,
  userDirectory: ReadonlyMap<string, ClinicUserDirectoryEntry>
) {
  return formatClinicUserName(value, userDirectory);
}

function getEventVariant(value: string): "blue" | "green" | "orange" | "red" | "gray" {
  if (value.includes("deleted")) return "red";
  if (value.includes("created") || value.includes("approved") || value.includes("converted")) {
    return "green";
  }
  if (value.includes("status_changed")) return "orange";
  if (value.includes("updated")) return "blue";
  return "gray";
}

function formatPayloadValue(key: string, value: unknown) {
  if (value === null || value === undefined) return null;

  if (key === "changed_fields" && Array.isArray(value)) {
    return value.length ? `${value.length} campo(s)` : "Sem mudanças relevantes";
  }

  if (key === "channel") {
    return formatChannel(value);
  }

  if (key === "item_type") {
    return formatItemType(value);
  }

  if (key.includes("status")) {
    return formatStatus(value);
  }

  if (
    key === "total" ||
    key === "unit_price" ||
    key === "item_discount" ||
    key === "line_total" ||
    key === "sale_price"
  ) {
    return formatCurrency(value);
  }

  if (key === "is_active" && typeof value === "boolean") {
    return value ? "Sim" : "Não";
  }

  if (key.endsWith("_id") && typeof value === "string") {
    return shortenId(value);
  }

  if (typeof value === "number") {
    return new Intl.NumberFormat("pt-BR").format(value);
  }

  if (typeof value === "boolean") {
    return value ? "Sim" : "Não";
  }

  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.join(", ");
  }

  return JSON.stringify(value);
}

function buildDetailItems(payload: Record<string, unknown>) {
  const preferredKeys = [
    "status_from",
    "status_to",
    "from_status",
    "to_status",
    "status",
    "quote_number",
    "total",
    "item_type",
    "quantity",
    "unit_price",
    "line_total",
    "channel",
    "delivery_status",
    "recipient_masked",
    "name",
    "kind",
    "sale_price",
    "current_stock",
    "exam_name",
    "vaccine_name",
    "dose",
    "points_delta",
    "reason",
    "balance_after",
    "changed_fields",
  ];

  const items: DetailItem[] = [];

  for (const key of preferredKeys) {
    if (!(key in payload)) continue;
    const value = formatPayloadValue(key, payload[key]);
    if (!value) continue;
    items.push({
      label: payloadKeyLabels[key] ?? humanizeCode(key),
      value,
    });
  }

  return items.slice(0, 4);
}

function buildSummary(row: AuditEventRow) {
  const payload = row.payload ?? {};
  const statusFrom = formatStatus(payload.status_from ?? payload.from_status);
  const statusTo = formatStatus(payload.status_to ?? payload.to_status);
  const total = formatCurrency(payload.total);
  const deliveryStatus = formatStatus(payload.delivery_status) ?? formatPayloadValue("delivery_status", payload.delivery_status);
  const channel = formatChannel(payload.channel);
  const recipient = formatPayloadValue("recipient_masked", payload.recipient_masked);
  const itemType = formatItemType(payload.item_type);
  const examName = formatPayloadValue("exam_name", payload.exam_name);
  const vaccineName = formatPayloadValue("vaccine_name", payload.vaccine_name);
  const catalogName = formatPayloadValue("name", payload.name);

  if (statusFrom && statusTo) {
    return `Status alterado de ${statusFrom} para ${statusTo}.`;
  }

  if (row.event_type.startsWith("quote_share") && channel && recipient) {
    return `Envio por ${channel} para ${recipient}${deliveryStatus ? ` com status ${deliveryStatus.toLowerCase()}` : ""}.`;
  }

  if (row.event_type.startsWith("quote_item") && itemType) {
    return `Item de ${itemType.toLowerCase()} registrado no orçamento${total ? ` com total ${total}` : ""}.`;
  }

  if (row.event_type.startsWith("quote") && total) {
    return `Orçamento com total ${total}.`;
  }

  if (row.event_type.startsWith("catalog_item") && catalogName) {
    return `${catalogName} registrado no catalogo.`;
  }

  if (row.event_type.startsWith("exam") && examName) {
    return `Exame ${examName} registrado para acompanhamento.`;
  }

  if (row.event_type.startsWith("vaccination") && vaccineName) {
    return `Vacina ${vaccineName} registrada para acompanhamento.`;
  }

  if (row.event_type === "loyalty.adjustment_created") {
    const points = formatPayloadValue("points_delta", payload.points_delta);
    const reason = formatPayloadValue("reason", payload.reason);
    const balanceAfter = formatPayloadValue("balance_after", payload.balance_after);
    return `Crédito manual de ${points ?? "-"} ponto(s)${balanceAfter ? ` com saldo final ${balanceAfter}` : ""}${reason ? `. Motivo: ${reason}.` : "."}`;
  }

  const details = buildDetailItems(payload);
  if (details.length > 0) {
    return details.map((item) => `${item.label}: ${item.value}`).join(" • ");
  }

  return "Evento registrado com payload disponível para consulta.";
}

export function AuditoriaPanel({
  clinicId,
  clinicName,
}: AuditoriaPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [events, setEvents] = useState<AuditEventRow[]>([]);
  const [clinicUsers, setClinicUsers] = useState<ClinicUserDirectoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [eventTypeFilter, setEventTypeFilter] = useState("all");
  const [entityTypeFilter, setEntityTypeFilter] = useState("all");

  const loadData = useCallback(
    async (showRefreshState: boolean) => {
      if (!supabase) {
        setErrorMessage(
          "Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.",
        );
        setLoading(false);
        return;
      }

      if (showRefreshState) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setErrorMessage(null);

      const [{ data, error }, userDirectory] = await Promise.all([
        supabase
          .from("audit_events")
          .select(
            "id, event_type, entity_type, entity_id, actor_user_id, payload, created_at",
          )
          .eq("clinic_id", clinicId)
          .order("created_at", { ascending: false })
          .limit(200),
        listClinicUserDirectory(supabase, clinicId)
      ]);

      if (error) {
        setEvents([]);
        setErrorMessage("Não foi possível carregar a auditoria.");
      } else {
        setEvents((data ?? []) as AuditEventRow[]);
      }

      setClinicUsers(userDirectory);

      setLoading(false);
      setRefreshing(false);
    },
    [clinicId, supabase],
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const clinicUserDirectory = useMemo(
    () => createClinicUserDirectoryMap(clinicUsers),
    [clinicUsers]
  );

  const eventTypeOptions = useMemo(() => {
    const values = Array.from(
      new Set(events.map((event) => event.event_type)),
    ).sort();

    return [
      { value: "all", label: "Todos os eventos" },
      ...values.map((value) => ({
        value,
        label: formatEventLabel(value),
      })),
    ];
  }, [events]);

  const entityTypeOptions = useMemo(() => {
    const values = Array.from(
      new Set(events.map((event) => event.entity_type)),
    ).sort();

    return [
      { value: "all", label: "Todas as entidades" },
      ...values.map((value) => ({
        value,
        label: formatEntityLabel(value),
      })),
    ];
  }, [events]);

  const filteredEvents = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return events.filter((event) => {
      if (eventTypeFilter !== "all" && event.event_type !== eventTypeFilter) {
        return false;
      }

      if (
        entityTypeFilter !== "all" &&
        event.entity_type !== entityTypeFilter
      ) {
        return false;
      }

      if (!term) return true;

      const searchableText = [
        formatEventLabel(event.event_type),
        formatEntityLabel(event.entity_type),
        event.entity_id ?? "",
        formatActor(event.actor_user_id, clinicUserDirectory),
        JSON.stringify(event.payload),
      ]
        .join(" ")
        .toLowerCase();

      return searchableText.includes(term);
    });
  }, [clinicUserDirectory, entityTypeFilter, eventTypeFilter, events, searchTerm]);

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Gestão", "Auditoria"]}
        title="Auditoria"
        description={`Trilha de eventos sensíveis e alterações operacionais da ${clinicName}.`}
        actions={
          <Button
            type="button"
            variant="secondary"
            onClick={() => void loadData(true)}
            disabled={loading || refreshing}
          >
            <RefreshCw
              size={15}
              className={refreshing ? styles.spin : undefined}
            />{" "}
            Atualizar
          </Button>
        }
      />

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}

      <Card>
        <CardHeader
          title="Filtros"
          description="Navegue pela trilha de auditoria por evento, entidade ou busca livre."
          actions={<FileSearch size={16} />}
        />
        <CardBody>
          <div className={styles.filters}>
            <Input
              id="audit-search"
              label="Busca"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Ex.: orçamento, vacina, membro, status"
            />
            <Select
              id="audit-event-type"
              label="Evento"
              value={eventTypeFilter}
              onChange={(event) => setEventTypeFilter(event.target.value)}
              options={eventTypeOptions}
            />
            <Select
              id="audit-entity-type"
              label="Entidade"
              value={entityTypeFilter}
              onChange={(event) => setEntityTypeFilter(event.target.value)}
              options={entityTypeOptions}
            />
          </div>
        </CardBody>
      </Card>

      <CollapsibleCardSection
        title="Eventos"
        description="Leitura simplificada da trilha auditada. O payload completo continua disponível em cada linha."
        storageKey="auditoria.eventos"
      >
        <DataTable
          data={filteredEvents}
          totalLabel={`${filteredEvents.length} evento(s)`}
          emptyMessage={
            loading ? "Carregando auditoria..." : "Nenhum evento encontrado."
          }
          columns={[
            {
              key: "event_type",
              header: "Evento",
              render: (row) => (
                <div className={styles.eventCell}>
                  <Badge variant={getEventVariant(row.event_type)}>
                    {formatEventLabel(row.event_type)}
                  </Badge>
                  <span className={styles.codeHint}>{row.event_type}</span>
                </div>
              ),
            },
            {
              key: "entity_type",
              header: "Contexto",
              render: (row) => (
                <div className={styles.contextCell}>
                  <strong>{formatEntityLabel(row.entity_type)}</strong>
                  <span className={styles.muted}>
                    ID: {shortenId(row.entity_id)}
                  </span>
                </div>
              ),
            },
            {
              key: "payload",
              header: "Resumo",
              render: (row) => {
                const details = buildDetailItems(row.payload ?? {});

                return (
                  <div className={styles.summaryCell}>
                    <p className={styles.summaryText}>{buildSummary(row)}</p>
                    {details.length > 0 ? (
                      <div className={styles.detailChips}>
                        {details.map((item) => (
                          <span
                            key={`${row.id}-${item.label}`}
                            className={styles.detailChip}
                          >
                            <strong>{item.label}:</strong> {item.value}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    <details className={styles.payloadDetails}>
                      <summary className={styles.payloadSummary}>
                        Ver payload completo
                      </summary>
                      <pre className={styles.payload}>
                        {JSON.stringify(row.payload, null, 2)}
                      </pre>
                    </details>
                  </div>
                );
              },
            },
            {
              key: "actor_user_id",
              header: "Ator",
              render: (row) => (
                <span className={styles.actorValue}>
                  {formatActor(row.actor_user_id, clinicUserDirectory)}
                </span>
              ),
            },
            {
              key: "created_at",
              header: "Quando",
              render: (row) => (
                <span className={styles.dateValue}>
                  {formatDate(row.created_at)}
                </span>
              ),
            },
          ]}
        />
      </CollapsibleCardSection>
    </div>
  );
}
