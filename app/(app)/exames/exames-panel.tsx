"use client";

import { FlaskConical, RefreshCw } from "lucide-react";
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
import styles from "./exames.module.css";

type ExamStatus = "requested" | "collected" | "processing" | "completed" | "cancelled";
type SupabaseRelation<T> = T | T[] | null;

interface ExamRow {
  id: string;
  customer_id: string;
  pet_id: string;
  exam_name: string;
  exam_category: string | null;
  laboratory_name: string | null;
  requested_date: string;
  collection_date: string | null;
  result_due_date: string | null;
  result_date: string | null;
  status: ExamStatus;
  result_summary: string | null;
  notes: string | null;
  customers: SupabaseRelation<{ full_name: string }>;
  pets: SupabaseRelation<{ name: string }>;
}

interface ExamesPanelProps {
  clinicId: string;
  clinicName: string;
  currentUserId: string;
  canWriteExams: boolean;
  canReadCustomers: boolean;
  canReadPets: boolean;
  initialData: {
    exams: ExamRow[];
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

function statusLabel(status: ExamStatus) {
  if (status === "requested") return "Solicitado";
  if (status === "collected") return "Coletado";
  if (status === "processing") return "Em análise";
  if (status === "completed") return "Concluído";
  return "Cancelado";
}

function statusVariant(status: ExamStatus) {
  if (status === "requested") return "blue";
  if (status === "collected") return "orange";
  if (status === "processing") return "orange";
  if (status === "completed") return "green";
  return "red";
}

export function ExamesPanel({
  clinicId,
  clinicName,
  currentUserId,
  canWriteExams,
  canReadCustomers,
  canReadPets,
  initialData
}: ExamesPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [exams, setExams] = useState<ExamRow[]>(initialData.exams);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [processingExamId, setProcessingExamId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialData.errorMessage);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");

  const [examCustomerId, setExamCustomerId] = useState("");
  const [examCustomerLabel, setExamCustomerLabel] = useState("");
  const [examPetId, setExamPetId] = useState("");
  const [examPetLabel, setExamPetLabel] = useState("");
  const [examName, setExamName] = useState("");
  const [examCategory, setExamCategory] = useState("");
  const [examLaboratory, setExamLaboratory] = useState("");
  const [examRequestedDate, setExamRequestedDate] = useState(todayDate());
  const [examDueDate, setExamDueDate] = useState("");
  const [examNotes, setExamNotes] = useState("");

  function resetExamForm() {
    setExamCustomerId("");
    setExamCustomerLabel("");
    setExamPetId("");
    setExamPetLabel("");
    setExamName("");
    setExamCategory("");
    setExamLaboratory("");
    setExamRequestedDate(todayDate());
    setExamDueDate("");
    setExamNotes("");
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

      const examsPromise = supabase
        .from("exam_orders")
        .select(
          "id, customer_id, pet_id, exam_name, exam_category, laboratory_name, requested_date, collection_date, result_due_date, result_date, status, result_summary, notes, customers(full_name), pets!exam_orders_pet_clinic_fk(name)"
        )
        .eq("clinic_id", clinicId)
        .order("requested_date", { ascending: false })
        .limit(700);

      const examsResult = await examsPromise;

      if (examsResult.error) {
        setErrorMessage("Não foi possível carregar os dados de exames.");
      }

      setExams((examsResult.data ?? []) as ExamRow[]);

      setLoading(false);
      setRefreshing(false);
    },
    [clinicId, supabase]
  );

  useEffect(() => {
    setExams(initialData.exams);
    setLoading(false);
    setRefreshing(false);
    setErrorMessage(initialData.errorMessage);
    setSuccessMessage(null);
  }, [initialData.errorMessage, initialData.exams]);

  useEffect(() => {
    resetExamForm();
    setSearchTerm("");
    setStatusFilter("todos");
    setProcessingExamId(null);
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
      if (!supabase || !canReadPets || !examCustomerId) return [];
      return searchPetOptions(supabase, clinicId, term, { customerId: examCustomerId });
    },
    [canReadPets, clinicId, examCustomerId, supabase]
  );

  const filteredExams = useMemo(() => {
    const normalizedTerm = searchTerm.trim().toLowerCase();
    return exams.filter((exam) => {
      const statusMatches = statusFilter === "todos" || exam.status === statusFilter;
      if (!statusMatches) return false;
      if (!normalizedTerm) return true;

      const petName = firstRelationItem(exam.pets)?.name ?? "";
      const tutor = firstRelationItem(exam.customers)?.full_name ?? "";
      const haystack = [
        exam.exam_name,
        exam.exam_category ?? "",
        exam.laboratory_name ?? "",
        petName,
        tutor
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedTerm);
    });
  }, [exams, searchTerm, statusFilter]);

  const kpis = useMemo(() => {
    const requested = exams.filter((exam) => exam.status === "requested").length;
    const inProgress = exams.filter(
      (exam) => exam.status === "collected" || exam.status === "processing"
    ).length;
    const completed = exams.filter((exam) => exam.status === "completed").length;
    const cancelled = exams.filter((exam) => exam.status === "cancelled").length;
    return { requested, inProgress, completed, cancelled };
  }, [exams]);

  async function handleCreateExam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!canWriteExams) {
      setErrorMessage("Seu perfil não possui permissão para criar exames.");
      return;
    }

    if (!supabase) return;

    if (!examCustomerId || !examPetId) {
      setErrorMessage("Selecione o tutor e o pet para registrar o exame.");
      return;
    }

    const normalizedExamName = examName.trim();
    if (normalizedExamName.length < 2) {
      setErrorMessage("Informe o nome do exame com pelo menos 2 caracteres.");
      return;
    }

    const { error } = await supabase.from("exam_orders").insert({
      clinic_id: clinicId,
      customer_id: examCustomerId,
      pet_id: examPetId,
      exam_name: normalizedExamName,
      exam_category: examCategory.trim() || null,
      laboratory_name: examLaboratory.trim() || null,
      requested_date: examRequestedDate || todayDate(),
      result_due_date: examDueDate || null,
      notes: examNotes.trim() || null,
      created_by: currentUserId
    });

    if (error) {
      setErrorMessage("Não foi possível cadastrar o exame.");
      return;
    }

    resetExamForm();
    setSuccessMessage("Exame cadastrado com sucesso.");
    await loadData(true);
  }

  async function updateExamStatus(exam: ExamRow, nextStatus: ExamStatus) {
    if (!canWriteExams || !supabase) return;

    setProcessingExamId(exam.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const updatePayload: {
      status: ExamStatus;
      collection_date?: string | null;
      result_date?: string | null;
    } = { status: nextStatus };

    if (nextStatus === "collected" && !exam.collection_date) {
      updatePayload.collection_date = todayDate();
    }

    if (nextStatus === "completed" && !exam.result_date) {
      updatePayload.result_date = todayDate();
    }

    if (nextStatus === "requested") {
      updatePayload.result_date = null;
    }

    const { error } = await supabase
      .from("exam_orders")
      .update(updatePayload)
      .eq("clinic_id", clinicId)
      .eq("id", exam.id);

    setProcessingExamId(null);

    if (error) {
      setErrorMessage("Não foi possível atualizar o status do exame.");
      return;
    }

    setSuccessMessage("Status do exame atualizado.");
    await loadData(true);
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Cadastros", "Exames"]}
        title="Exames"
        description={`Solicitação, acompanhamento e rastreabilidade de exames da ${clinicName}.`}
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
          <p className={styles.kpiLabel}>Solicitados</p>
          <p className={styles.kpiValue}>{kpis.requested}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Em andamento</p>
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
          title="Novo exame"
          description="Registre uma solicitação e acompanhe o status até o resultado."
        />
        <CardBody>
          <form className={styles.formGrid} onSubmit={handleCreateExam}>
            <AutocompleteSelect
              id="exam-customer"
              label="Tutor"
              helpText="Cliente responsável pelo pet."
              value={examCustomerId}
              selectedLabel={examCustomerLabel}
              onSelectedLabelChange={setExamCustomerLabel}
              onChange={(nextValue) => {
                setExamCustomerId(nextValue);
                setExamPetId("");
                setExamPetLabel("");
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
              id="exam-pet"
              label="Pet"
              helpText="Pet para o qual o exame será solicitado."
              value={examPetId}
              selectedLabel={examPetLabel}
              onSelectedLabelChange={setExamPetLabel}
              onChange={setExamPetId}
              onSearch={loadPetOptions}
              placeholder={
                examCustomerId ? "Digite o nome do pet" : "Selecione o tutor primeiro"
              }
              disabled={!canReadPets || !examCustomerId}
              noResultsText={
                examCustomerId
                  ? "Nenhum pet encontrado"
                  : "Selecione o tutor para buscar pets"
              }
              required
            />
            <Input
              id="exam-name"
              label="Nome do exame"
              helpText="Ex.: Hemograma completo, ALT/TGP, Ultrassom abdominal."
              value={examName}
              onChange={(event) => setExamName(event.target.value)}
              required
            />
            <Input
              id="exam-category"
              label="Categoria"
              helpText="Ex.: Laboratorial, Imagem, Citologia."
              value={examCategory}
              onChange={(event) => setExamCategory(event.target.value)}
            />
            <Input
              id="exam-lab"
              label="Laboratório"
              helpText="Laboratório parceiro responsável pela análise."
              value={examLaboratory}
              onChange={(event) => setExamLaboratory(event.target.value)}
            />
            <Input
              id="exam-requested-date"
              type="date"
              label="Data da solicitação"
              helpText="Data em que o exame foi prescrito/coletado."
              value={examRequestedDate}
              onChange={(event) => setExamRequestedDate(event.target.value)}
            />
            <Input
              id="exam-due-date"
              type="date"
              label="Previsão de resultado"
              helpText="Prazo esperado para entrega do laudo."
              value={examDueDate}
              onChange={(event) => setExamDueDate(event.target.value)}
            />
            <Textarea
              id="exam-notes"
              label="Observações"
              helpText="Contexto clínico, preparo ou observações para laboratório."
              value={examNotes}
              onChange={(event) => setExamNotes(event.target.value)}
              rows={3}
            />
            <div className={styles.formActions}>
              <Button type="submit" disabled={!canWriteExams || loading}>
                <FlaskConical size={15} /> Criar exame
              </Button>
              {!canWriteExams ? (
                <span className={styles.muted}>Sem permissão `exams.write`</span>
              ) : null}
            </div>
          </form>
        </CardBody>
      </Card>

      <CollapsibleCardSection
        title="Base de exames"
        description="Filtre e acompanhe o ciclo completo de cada solicitação."
        storageKey="exames.base"
      >
          <div className={styles.filtersGrid}>
            <Input
              id="exams-search"
              label="Buscar exame"
              helpText="Filtre por exame, tutor, pet, categoria ou laboratório."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Exame, tutor, pet, categoria ou laboratório"
            />
            <Select
              id="exams-status"
              label="Status"
              helpText="Mostra exames por etapa do fluxo."
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { value: "todos", label: "Todos" },
                { value: "requested", label: "Solicitado" },
                { value: "collected", label: "Coletado" },
                { value: "processing", label: "Em análise" },
                { value: "completed", label: "Concluído" },
                { value: "cancelled", label: "Cancelado" }
              ]}
            />
          </div>

          <DataTable
            data={filteredExams}
            totalLabel={`${filteredExams.length} exame(s) listado(s)`}
            emptyMessage={loading ? "Carregando exames..." : "Nenhum exame encontrado."}
            columns={[
              {
                key: "exam_name",
                header: "Exame",
                render: (row) => (
                  <div className={styles.entityCell}>
                    <strong>{row.exam_name}</strong>
                    <span>
                      {row.exam_category ?? "Sem categoria"}
                      {row.laboratory_name ? ` | ${row.laboratory_name}` : ""}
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
                key: "requested_date",
                header: "Solicitado",
                render: (row) => formatDate(row.requested_date)
              },
              {
                key: "result_due_date",
                header: "Previsão",
                render: (row) => formatDate(row.result_due_date)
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
                    {canWriteExams ? (
                      <>
                        {row.status === "requested" ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => void updateExamStatus(row, "collected")}
                              disabled={processingExamId === row.id}
                            >
                              Coletar
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => void updateExamStatus(row, "processing")}
                              disabled={processingExamId === row.id}
                            >
                              Em análise
                            </Button>
                          </>
                        ) : null}
                        {row.status === "collected" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => void updateExamStatus(row, "processing")}
                            disabled={processingExamId === row.id}
                          >
                            Em análise
                          </Button>
                        ) : null}
                        {row.status === "processing" ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void updateExamStatus(row, "completed")}
                            disabled={processingExamId === row.id}
                          >
                            Concluir
                          </Button>
                        ) : null}
                        {row.status !== "completed" && row.status !== "cancelled" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="danger"
                            onClick={() => void updateExamStatus(row, "cancelled")}
                            disabled={processingExamId === row.id}
                          >
                            Cancelar
                          </Button>
                        ) : null}
                        {row.status === "completed" || row.status === "cancelled" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => void updateExamStatus(row, "requested")}
                            disabled={processingExamId === row.id}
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





