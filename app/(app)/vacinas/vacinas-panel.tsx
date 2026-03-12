"use client";

import { RefreshCw, Syringe } from "lucide-react";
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
import styles from "./vacinas.module.css";

type VaccinationStatus = "scheduled" | "completed" | "overdue" | "cancelled";
type SupabaseRelation<T> = T | T[] | null;

interface VaccinationRow {
  id: string;
  customer_id: string;
  pet_id: string;
  vaccine_name: string;
  dose: string | null;
  application_date: string | null;
  next_due_date: string | null;
  status: VaccinationStatus;
  batch_number: string | null;
  manufacturer: string | null;
  notes: string | null;
  customers: SupabaseRelation<{ full_name: string }>;
  pets: SupabaseRelation<{ name: string }>;
}

interface VacinasPanelProps {
  clinicId: string;
  clinicName: string;
  currentUserId: string;
  canWriteVaccines: boolean;
  canReadCustomers: boolean;
  canReadPets: boolean;
  initialData: {
    vaccinations: VaccinationRow[];
    errorMessage: string | null;
  };
}

function todayDate() {
  return new Date().toISOString().slice(0, 10);
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function formatDate(value: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(parsed);
}

function statusLabel(status: VaccinationStatus) {
  if (status === "scheduled") return "Agendada";
  if (status === "completed") return "Aplicada";
  if (status === "overdue") return "Atrasada";
  return "Cancelada";
}

function statusVariant(status: VaccinationStatus) {
  if (status === "scheduled") return "blue";
  if (status === "completed") return "green";
  if (status === "overdue") return "orange";
  return "red";
}

export function VacinasPanel({
  clinicId,
  clinicName,
  currentUserId,
  canWriteVaccines,
  canReadCustomers,
  canReadPets,
  initialData
}: VacinasPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [vaccinations, setVaccinations] = useState<VaccinationRow[]>(initialData.vaccinations);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [processingVaccinationId, setProcessingVaccinationId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialData.errorMessage);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");

  const [customerId, setCustomerId] = useState("");
  const [customerLabel, setCustomerLabel] = useState("");
  const [petId, setPetId] = useState("");
  const [petLabel, setPetLabel] = useState("");
  const [vaccineName, setVaccineName] = useState("");
  const [dose, setDose] = useState("");
  const [applicationDate, setApplicationDate] = useState("");
  const [nextDueDate, setNextDueDate] = useState("");
  const [vaccineStatus, setVaccineStatus] = useState<VaccinationStatus>("scheduled");
  const [batchNumber, setBatchNumber] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [notes, setNotes] = useState("");

  function resetVaccinationForm() {
    setCustomerId("");
    setCustomerLabel("");
    setPetId("");
    setPetLabel("");
    setVaccineName("");
    setDose("");
    setApplicationDate("");
    setNextDueDate("");
    setVaccineStatus("scheduled");
    setBatchNumber("");
    setManufacturer("");
    setNotes("");
  }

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

      const vaccinationsPromise = supabase
        .from("vaccinations")
        .select(
          "id, customer_id, pet_id, vaccine_name, dose, application_date, next_due_date, status, batch_number, manufacturer, notes, customers(full_name), pets!vaccinations_pet_clinic_fk(name)"
        )
        .eq("clinic_id", clinicId)
        .order("created_at", { ascending: false })
        .limit(700);

      const vaccinationsResult = await vaccinationsPromise;

      if (vaccinationsResult.error) {
        setErrorMessage("Não foi possível carregar os dados de vacinação.");
      }

      setVaccinations((vaccinationsResult.data ?? []) as VaccinationRow[]);

      setLoading(false);
      setRefreshing(false);
    },
    [clinicId, supabase]
  );

  useEffect(() => {
    setVaccinations(initialData.vaccinations);
    setLoading(false);
    setRefreshing(false);
    setErrorMessage(initialData.errorMessage);
    setSuccessMessage(null);
  }, [initialData.errorMessage, initialData.vaccinations]);

  useEffect(() => {
    resetVaccinationForm();
    setSearchTerm("");
    setStatusFilter("todos");
    setProcessingVaccinationId(null);
    setErrorMessage(initialData.errorMessage);
    setSuccessMessage(null);
  }, [clinicId, initialData.errorMessage]);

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

  const filteredVaccinations = useMemo(() => {
    const normalizedTerm = searchTerm.trim().toLowerCase();
    return vaccinations.filter((vaccination) => {
      const statusMatches = statusFilter === "todos" || vaccination.status === statusFilter;
      if (!statusMatches) return false;
      if (!normalizedTerm) return true;

      const pet = firstRelationItem(vaccination.pets)?.name ?? "";
      const tutor = firstRelationItem(vaccination.customers)?.full_name ?? "";
      const haystack = [
        vaccination.vaccine_name,
        vaccination.dose ?? "",
        vaccination.batch_number ?? "",
        vaccination.manufacturer ?? "",
        pet,
        tutor
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedTerm);
    });
  }, [searchTerm, statusFilter, vaccinations]);

  const kpis = useMemo(() => {
    const scheduled = vaccinations.filter((item) => item.status === "scheduled").length;
    const overdue = vaccinations.filter((item) => item.status === "overdue").length;
    const completed = vaccinations.filter((item) => item.status === "completed").length;
    const cancelled = vaccinations.filter((item) => item.status === "cancelled").length;
    return { scheduled, overdue, completed, cancelled };
  }, [vaccinations]);

  async function handleCreateVaccination(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!canWriteVaccines) {
      setErrorMessage("Seu perfil não possui permissão para criar registros de vacinação.");
      return;
    }

    if (!supabase) return;

    if (!customerId || !petId) {
      setErrorMessage("Selecione o tutor e o pet para registrar a vacinação.");
      return;
    }

    const normalizedVaccineName = vaccineName.trim();
    if (normalizedVaccineName.length < 2) {
      setErrorMessage("Informe o nome da vacina com pelo menos 2 caracteres.");
      return;
    }

    const appliedDate =
      vaccineStatus === "completed" ? applicationDate || todayDate() : applicationDate || null;

    if (appliedDate && nextDueDate && nextDueDate < appliedDate) {
      setErrorMessage("A próxima dose não pode ser anterior à data de aplicação.");
      return;
    }

    const { error } = await supabase.from("vaccinations").insert({
      clinic_id: clinicId,
      customer_id: customerId,
      pet_id: petId,
      vaccine_name: normalizedVaccineName,
      dose: dose.trim() || null,
      application_date: appliedDate,
      next_due_date: nextDueDate || null,
      status: vaccineStatus,
      batch_number: batchNumber.trim() || null,
      manufacturer: manufacturer.trim() || null,
      notes: notes.trim() || null,
      created_by: currentUserId
    });

    if (error) {
      setErrorMessage("Não foi possível criar o registro de vacinação.");
      return;
    }

    setCustomerId("");
    setCustomerLabel("");
    setPetId("");
    setPetLabel("");
    setVaccineName("");
    setDose("");
    setApplicationDate("");
    setNextDueDate("");
    setVaccineStatus("scheduled");
    setBatchNumber("");
    setManufacturer("");
    setNotes("");
    setSuccessMessage("Vacinação registrada com sucesso.");
    await loadData(true);
  }

  async function updateVaccinationStatus(
    vaccination: VaccinationRow,
    nextStatus: VaccinationStatus
  ) {
    if (!canWriteVaccines || !supabase) return;

    setProcessingVaccinationId(vaccination.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const updatePayload: {
      status: VaccinationStatus;
      application_date?: string | null;
    } = { status: nextStatus };

    if (nextStatus === "completed" && !vaccination.application_date) {
      updatePayload.application_date = todayDate();
    }

    if (nextStatus === "scheduled") {
      updatePayload.application_date = vaccination.application_date;
    }

    const { error } = await supabase
      .from("vaccinations")
      .update(updatePayload)
      .eq("clinic_id", clinicId)
      .eq("id", vaccination.id);

    setProcessingVaccinationId(null);

    if (error) {
      setErrorMessage("Não foi possível atualizar o status da vacinação.");
      return;
    }

    setSuccessMessage("Status da vacinação atualizado.");
    await loadData(true);
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Cadastros", "Vacinas"]}
        title="Vacinas"
        description={`Controle de aplicação, pendências e rastreabilidade de vacinas da ${clinicName}.`}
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
          <p className={styles.kpiLabel}>Agendadas</p>
          <p className={styles.kpiValue}>{kpis.scheduled}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Atrasadas</p>
          <p className={styles.kpiValue}>{kpis.overdue}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Aplicadas</p>
          <p className={styles.kpiValue}>{kpis.completed}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Canceladas</p>
          <p className={styles.kpiValue}>{kpis.cancelled}</p>
        </article>
      </section>

      <Card>
        <CardHeader
          title="Novo registro de vacinação"
          description="Registre novas aplicações e doses futuras com rastreabilidade."
        />
        <CardBody>
          <form className={styles.formGrid} onSubmit={handleCreateVaccination}>
            <AutocompleteSelect
              id="vaccine-customer"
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
              id="vaccine-pet"
              label="Pet"
              helpText="Pet que receberá a dose."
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
            <Input
              id="vaccine-name"
              label="Vacina"
              helpText="Ex.: V10, Antirrábica, Giárdia."
              value={vaccineName}
              onChange={(event) => setVaccineName(event.target.value)}
              required
            />
            <Input
              id="vaccine-dose"
              label="Dose"
              helpText="Ex.: 1ª dose, reforço anual."
              value={dose}
              onChange={(event) => setDose(event.target.value)}
            />
            <Select
              id="vaccine-status"
              label="Status"
              helpText="Defina se está agendada, aplicada, atrasada ou cancelada."
              value={vaccineStatus}
              onChange={(event) => setVaccineStatus(event.target.value as VaccinationStatus)}
              options={[
                { value: "scheduled", label: "Agendada" },
                { value: "completed", label: "Aplicada" },
                { value: "overdue", label: "Atrasada" },
                { value: "cancelled", label: "Cancelada" }
              ]}
            />
            <Input
              id="vaccine-application-date"
              type="date"
              label="Data de aplicação"
              helpText="Obrigatória para status Aplicada (se vazio, preenche com hoje)."
              value={applicationDate}
              onChange={(event) => setApplicationDate(event.target.value)}
            />
            <Input
              id="vaccine-next-due-date"
              type="date"
              label="Próxima dose"
              helpText="Data planejada para reforço ou próxima aplicação."
              value={nextDueDate}
              onChange={(event) => setNextDueDate(event.target.value)}
            />
            <Input
              id="vaccine-batch"
              label="Lote"
              helpText="Número do lote aplicado para rastreabilidade."
              value={batchNumber}
              onChange={(event) => setBatchNumber(event.target.value)}
            />
            <Input
              id="vaccine-manufacturer"
              label="Fabricante"
              helpText="Laboratório/fabricante da vacina."
              value={manufacturer}
              onChange={(event) => setManufacturer(event.target.value)}
            />
            <Textarea
              id="vaccine-notes"
              label="Observações"
              helpText="Intercorrências, reações e anotações clínicas relevantes."
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
            />
            <div className={styles.formActions}>
              <Button type="submit" disabled={!canWriteVaccines || loading}>
                <Syringe size={15} /> Criar registro
              </Button>
              {!canWriteVaccines ? (
                <span className={styles.muted}>Sem permissão `vaccines.write`</span>
              ) : null}
            </div>
          </form>
        </CardBody>
      </Card>

      <CollapsibleCardSection
        title="Base de vacinação"
        description="Acompanhe aplicações, atrasos e próximas doses."
        storageKey="vacinas.base"
      >
          <div className={styles.filtersGrid}>
            <Input
              id="vaccines-search"
              label="Buscar vacinação"
              helpText="Filtre por vacina, tutor, pet, lote ou fabricante."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Vacina, tutor, pet, lote ou fabricante"
            />
            <Select
              id="vaccines-status"
              label="Status"
              helpText="Mostra registros por etapa do ciclo vacinal."
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { value: "todos", label: "Todos" },
                { value: "scheduled", label: "Agendada" },
                { value: "completed", label: "Aplicada" },
                { value: "overdue", label: "Atrasada" },
                { value: "cancelled", label: "Cancelada" }
              ]}
            />
          </div>

          <DataTable
            data={filteredVaccinations}
            totalLabel={`${filteredVaccinations.length} registro(s) listado(s)`}
            emptyMessage={loading ? "Carregando vacinações..." : "Nenhum registro encontrado."}
            columns={[
              {
                key: "vaccine_name",
                header: "Vacina",
                render: (row) => (
                  <div className={styles.entityCell}>
                    <strong>{row.vaccine_name}</strong>
                    <span>
                      {row.dose ?? "Dose não informada"}
                      {row.batch_number ? ` | Lote ${row.batch_number}` : ""}
                    </span>
                  </div>
                )
              },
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
                key: "application_date",
                header: "Aplicação",
                render: (row) => formatDate(row.application_date)
              },
              {
                key: "next_due_date",
                header: "Próxima dose",
                render: (row) => formatDate(row.next_due_date)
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
                render: (row) => (
                  <div className={styles.actionsInline}>
                    {canWriteVaccines ? (
                      <>
                        {row.status === "scheduled" || row.status === "overdue" ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void updateVaccinationStatus(row, "completed")}
                            disabled={processingVaccinationId === row.id}
                          >
                            Aplicar
                          </Button>
                        ) : null}
                        {row.status === "scheduled" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => void updateVaccinationStatus(row, "overdue")}
                            disabled={processingVaccinationId === row.id}
                          >
                            Marcar atraso
                          </Button>
                        ) : null}
                        {row.status !== "cancelled" && row.status !== "completed" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="danger"
                            onClick={() => void updateVaccinationStatus(row, "cancelled")}
                            disabled={processingVaccinationId === row.id}
                          >
                            Cancelar
                          </Button>
                        ) : null}
                        {row.status === "completed" || row.status === "cancelled" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => void updateVaccinationStatus(row, "scheduled")}
                            disabled={processingVaccinationId === row.id}
                          >
                            Reabrir
                          </Button>
                        ) : null}
                      </>
                    ) : (
                      <span className={styles.muted}>Sem ação</span>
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



