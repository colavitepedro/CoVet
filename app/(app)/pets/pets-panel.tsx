"use client";

import Link from "next/link";
import { PawPrint, RefreshCw } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { searchCustomerOptions } from "@/lib/fk-autocomplete";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./pets.module.css";

interface CustomerRow {
  id: string;
  full_name: string;
  is_active: boolean;
}

interface PetRow {
  id: string;
  customer_id: string;
  name: string;
  species: string;
  breed: string | null;
  sex: string | null;
  birth_date: string | null;
  weight_kg: number | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  deleted_at: string | null;
}

interface PetsPanelProps {
  clinicId: string;
  clinicName: string;
  currentUserId: string;
  canReadCustomers: boolean;
  canWritePets: boolean;
  initialData: {
    customers: CustomerRow[];
    pets: PetRow[];
    errorMessage: string | null;
  };
}

function formatDate(value: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(parsed);
}

function statusVariant(isActive: boolean) {
  return isActive ? "green" : "red";
}

function statusLabel(isActive: boolean) {
  return isActive ? "Ativo" : "Inativo";
}

export function PetsPanel({
  clinicId,
  clinicName,
  currentUserId,
  canReadCustomers,
  canWritePets,
  initialData
}: PetsPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [customers, setCustomers] = useState<CustomerRow[]>(initialData.customers);
  const [pets, setPets] = useState<PetRow[]>(initialData.pets);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [processingPetId, setProcessingPetId] = useState<string | null>(null);
  const [submittingPet, setSubmittingPet] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [errorMessage, setErrorMessage] = useState<string | null>(initialData.errorMessage);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const [petCustomerId, setPetCustomerId] = useState("");
  const [petCustomerLabel, setPetCustomerLabel] = useState("");
  const [petName, setPetName] = useState("");
  const [petSpecies, setPetSpecies] = useState("Canino");
  const [petBreed, setPetBreed] = useState("");
  const [petSex, setPetSex] = useState("Não informado");
  const [petBirthDate, setPetBirthDate] = useState("");
  const [petWeight, setPetWeight] = useState("");
  const [petNotes, setPetNotes] = useState("");
  const [editingPetId, setEditingPetId] = useState<string | null>(null);
  const formCardRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  function resetPetForm() {
    setEditingPetId(null);
    setPetCustomerId("");
    setPetCustomerLabel("");
    setPetName("");
    setPetSpecies("Canino");
    setPetBreed("");
    setPetSex("Não informado");
    setPetBirthDate("");
    setPetWeight("");
    setPetNotes("");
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

      if (showRefreshState) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setErrorMessage(null);

      const petsPromise = supabase
        .from("pets")
        .select(
          "id, customer_id, name, species, breed, sex, birth_date, weight_kg, notes, is_active, created_at, deleted_at"
        )
        .eq("clinic_id", clinicId)
        .order("created_at", { ascending: false })
        .limit(1000);

      const customersPromise = canReadCustomers
        ? supabase
            .from("customers")
            .select("id, full_name, is_active")
            .eq("clinic_id", clinicId)
            .order("full_name", { ascending: true })
            .limit(1000)
        : Promise.resolve({ data: [] as CustomerRow[], error: null });

      const [petsResult, customersResult] = await Promise.all([petsPromise, customersPromise]);

      if (petsResult.error) {
        setPets([]);
        setCustomers([]);
        setErrorMessage("Não foi possível carregar os pets.");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      setPets((petsResult.data ?? []) as PetRow[]);

      if (customersResult.error) {
        setCustomers([]);
        setErrorMessage("Pets carregados, mas não foi possível carregar a base de clientes.");
      } else {
        setCustomers((customersResult.data ?? []) as CustomerRow[]);
      }

      setLoading(false);
      setRefreshing(false);
    },
    [canReadCustomers, clinicId, supabase]
  );

  useEffect(() => {
    setCustomers(initialData.customers);
    setPets(initialData.pets);
    setLoading(false);
    setRefreshing(false);
    setErrorMessage(initialData.errorMessage);
    setFeedbackMessage(null);
  }, [initialData.customers, initialData.errorMessage, initialData.pets]);

  useEffect(() => {
    resetPetForm();
    setSearchTerm("");
    setStatusFilter("todos");
    setProcessingPetId(null);
    setErrorMessage(initialData.errorMessage);
    setFeedbackMessage(null);
  }, [clinicId, initialData.errorMessage]);

  const customerMap = useMemo(
    () => new Map(customers.map((customer) => [customer.id, customer.full_name])),
    [customers]
  );

  const loadCustomerOptions = useCallback(
    async (term: string) => {
      if (!supabase || !canReadCustomers) return [];
      return searchCustomerOptions(supabase, clinicId, term);
    },
    [canReadCustomers, clinicId, supabase]
  );

  const filteredPets = useMemo(() => {
    const normalizedTerm = searchTerm.trim().toLowerCase();

    return pets.filter((pet) => {
      const statusMatches =
        statusFilter === "todos" ||
        (statusFilter === "ativos" && pet.is_active) ||
        (statusFilter === "inativos" && !pet.is_active);

      if (!statusMatches) return false;
      if (!normalizedTerm) return true;

      const customerName = customerMap.get(pet.customer_id) ?? "";
      const haystack = [pet.name, pet.species, pet.breed ?? "", customerName]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedTerm);
    });
  }, [customerMap, pets, searchTerm, statusFilter]);

  const activePets = useMemo(() => pets.filter((pet) => pet.is_active).length, [pets]);

  function handleStartEditPet(pet: PetRow) {
    if (!canWritePets) return;
    setErrorMessage(null);
    setFeedbackMessage("Pet carregado para edição.");
    setEditingPetId(pet.id);
    setPetCustomerId(pet.customer_id);
    setPetCustomerLabel(customerMap.get(pet.customer_id) ?? "");
    setPetName(pet.name);
    setPetSpecies(pet.species);
    setPetBreed(pet.breed ?? "");
    setPetSex(pet.sex ?? "Não informado");
    setPetBirthDate(pet.birth_date ?? "");
    setPetWeight(pet.weight_kg === null ? "" : String(pet.weight_kg));
    setPetNotes(pet.notes ?? "");
  }

  useEffect(() => {
    if (!editingPetId) return;

    requestAnimationFrame(() => {
      formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      const petNameInput = formRef.current?.querySelector<HTMLInputElement>("#pet-name");
      petNameInput?.focus();
    });
  }, [editingPetId]);

  async function handleCreatePet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);

    if (!canWritePets) {
      setErrorMessage("Seu perfil não possui permissão para cadastrar pets.");
      return;
    }

    if (!supabase) {
      setErrorMessage(
        "Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    if (!petCustomerId) {
      setErrorMessage("Selecione um tutor para vincular o pet.");
      return;
    }

    const normalizedPetName = petName.trim();
    if (normalizedPetName.length < 2) {
      setErrorMessage("Informe o nome do pet com pelo menos 2 caracteres.");
      return;
    }

    const weight = petWeight.trim() ? Number(petWeight.replace(",", ".")) : null;
    if (weight !== null && (!Number.isFinite(weight) || weight <= 0)) {
      setErrorMessage("Peso inválido. Informe um valor maior que zero.");
      return;
    }

    setSubmittingPet(true);
    const payload = {
      customer_id: petCustomerId,
      name: normalizedPetName,
      species: petSpecies.trim(),
      breed: petBreed.trim() || null,
      sex: petSex.trim() || null,
      birth_date: petBirthDate || null,
      weight_kg: weight,
      notes: petNotes.trim() || null
    };

    let error: { message?: string } | null = null;
    if (editingPetId) {
      const result = await supabase
        .from("pets")
        .update(payload)
        .eq("clinic_id", clinicId)
        .eq("id", editingPetId);
      error = result.error;
    } else {
      const result = await supabase.from("pets").insert({
        clinic_id: clinicId,
        created_by: currentUserId,
        ...payload
      });
      error = result.error;
    }

    setSubmittingPet(false);

    if (error) {
      setErrorMessage(
        editingPetId
          ? "Não foi possível atualizar o pet. Confira os dados e tente novamente."
          : "Não foi possível cadastrar o pet. Confira os dados e tente novamente."
      );
      return;
    }

    resetPetForm();
    setFeedbackMessage(editingPetId ? "Pet atualizado com sucesso." : "Pet cadastrado com sucesso.");
    await loadData(true);
  }

  async function togglePetStatus(pet: PetRow) {
    if (!canWritePets || !supabase) return;

    const nextStatus = !pet.is_active;
    setProcessingPetId(pet.id);
    setErrorMessage(null);
    setFeedbackMessage(null);

    const { error } = await supabase
      .from("pets")
      .update({
        is_active: nextStatus,
        deleted_at: nextStatus ? null : new Date().toISOString()
      })
      .eq("clinic_id", clinicId)
      .eq("id", pet.id);

    setProcessingPetId(null);

    if (error) {
      setErrorMessage("Não foi possível atualizar o status do pet.");
      return;
    }

    setFeedbackMessage(nextStatus ? "Pet reativado com sucesso." : "Pet inativado com sucesso.");
    await loadData(true);
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Cadastros", "Pets"]}
        title="Pets"
        description={`Cadastro de pets da ${clinicName}.`}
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
      {feedbackMessage ? <p className={styles.success}>{feedbackMessage}</p> : null}

      <section className={styles.kpiGrid}>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Pets cadastrados</p>
          <p className={styles.kpiValue}>{pets.length}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Pets ativos</p>
          <p className={styles.kpiValue}>{activePets}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Pets inativos</p>
          <p className={styles.kpiValue}>{pets.length - activePets}</p>
        </article>
      </section>

      <div ref={formCardRef}>
      <Card>
        <CardHeader
          title={editingPetId ? "Editar pet" : "Novo pet"}
          description={
            editingPetId
              ? "Atualize os dados do pet selecionado."
              : "Registre o pet e vincule ao tutor."
          }
        />
        <CardBody>
          <form ref={formRef} className={styles.formCard} onSubmit={handleCreatePet}>
            <AutocompleteSelect
              id="pet-customer"
              label="Tutor"
              helpText="Cliente responsável por este pet. O vínculo define histórico e perfil do tutor."
              value={petCustomerId}
              selectedLabel={petCustomerLabel}
              onSelectedLabelChange={setPetCustomerLabel}
              onChange={setPetCustomerId}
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
            <Input
              id="pet-name"
              label="Nome do pet"
              helpText="Nome principal usado no atendimento e no prontuário."
              value={petName}
              onChange={(event) => setPetName(event.target.value)}
              placeholder="Ex.: Thor"
              required
            />
            <Select
              id="pet-species"
              label="Espécie"
              helpText="Espécie biológica principal para protocolos e relatórios."
              value={petSpecies}
              onChange={(event) => setPetSpecies(event.target.value)}
              options={[
                { value: "Canino", label: "Canino" },
                { value: "Felino", label: "Felino" },
                { value: "Ave", label: "Ave" },
                { value: "Roedor", label: "Roedor" },
                { value: "Réptil", label: "Réptil" },
                { value: "Outro", label: "Outro" }
              ]}
            />
            <Input
              id="pet-breed"
              label="Raça"
              helpText="Raça do pet para histórico clínico e triagem."
              value={petBreed}
              onChange={(event) => setPetBreed(event.target.value)}
              placeholder="Ex.: Labrador"
            />
            <Select
              id="pet-sex"
              label="Sexo"
              helpText="Informação importante para condutas clínicas e vacinais."
              value={petSex}
              onChange={(event) => setPetSex(event.target.value)}
              options={[
                { value: "Macho", label: "Macho" },
                { value: "Fêmea", label: "Fêmea" },
                { value: "Não informado", label: "Não informado" }
              ]}
            />
            <div className={styles.inlineFields}>
              <Input
                id="pet-birth-date"
                type="date"
                label="Nascimento"
                helpText="Data de nascimento estimada ou exata, usada para idade e protocolos."
                value={petBirthDate}
                onChange={(event) => setPetBirthDate(event.target.value)}
              />
              <Input
                id="pet-weight"
                type="text"
                label="Peso (kg)"
                helpText="Peso atual para dosagens, acompanhamento e segurança clínica."
                value={petWeight}
                onChange={(event) => setPetWeight(event.target.value)}
                placeholder="Ex.: 12,5"
              />
            </div>
            <Textarea
              id="pet-notes"
              label="Observações"
              helpText="Alergias, comportamento, restrições e orientações recorrentes."
              className={styles.textarea}
              value={petNotes}
              onChange={(event) => setPetNotes(event.target.value)}
              placeholder="Alergias, comportamento, cuidados"
              rows={3}
            />
            <div className={styles.formActions}>
              <Button type="submit" disabled={submittingPet || !canWritePets || loading}>
                <PawPrint size={15} />
                {submittingPet
                  ? "Salvando..."
                  : editingPetId
                    ? "Salvar alterações"
                    : "Criar pet"}
              </Button>
              {editingPetId ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={resetPetForm}
                  disabled={submittingPet}
                >
                  Cancelar edição
                </Button>
              ) : null}
              {!canWritePets ? (
                <span className={styles.muted}>Sem permissão `pets.write`</span>
              ) : null}
            </div>
          </form>
        </CardBody>
      </Card>
      </div>

      <CollapsibleCardSection
        title="Base de pets"
        description="Use filtros para localizar e manter o status cadastral."
        storageKey="pets.base"
      >
          <div className={styles.filtersGrid}>
            <Input
              id="pets-search"
              label="Buscar pet"
              helpText="Filtre por nome do pet, espécie, raça ou tutor."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Nome, espécie, raça ou tutor"
            />
            <Select
              id="pets-status"
              label="Status"
              helpText="Mostra todos os pets ou somente ativos/inativos."
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { value: "todos", label: "Todos" },
                { value: "ativos", label: "Ativos" },
                { value: "inativos", label: "Inativos" }
              ]}
            />
          </div>

          <DataTable
            data={filteredPets}
            totalLabel={`${filteredPets.length} pet(s) listado(s)`}
            emptyMessage={loading ? "Carregando pets..." : "Nenhum pet encontrado."}
            columns={[
              {
                key: "name",
                header: "Pet",
                render: (row) => (
                  <div className={styles.entityCell}>
                    <strong>{row.name}</strong>
                    <span>
                      {row.species}
                      {row.breed ? ` | ${row.breed}` : ""}
                    </span>
                  </div>
                )
              },
              {
                key: "customer_id",
                header: "Tutor",
                render: (row) => {
                  const tutor = customerMap.get(row.customer_id);
                  if (!tutor) return "Tutor não encontrado";
                  return (
                    <Link href={`/clientes/${row.customer_id}`} className={styles.customerLink}>
                      {tutor}
                    </Link>
                  );
                }
              },
              {
                key: "birth_date",
                header: "Nascimento",
                render: (row) => formatDate(row.birth_date)
              },
              {
                key: "is_active",
                header: "Status",
                render: (row) => (
                  <Badge variant={statusVariant(row.is_active)}>{statusLabel(row.is_active)}</Badge>
                )
              },
              {
                key: "id",
                header: "Ações",
                render: (row) => (
                  <div className={styles.actionsInline}>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleStartEditPet(row)}
                      disabled={!canWritePets || processingPetId === row.id || loading}
                    >
                      Editar
                    </Button>
                    <Link href={`/clientes/${row.customer_id}`} className="ui-button secondary sm">
                      Ver tutor
                    </Link>
                    <Button
                      type="button"
                      variant={row.is_active ? "danger" : "secondary"}
                      size="sm"
                      onClick={() => void togglePetStatus(row)}
                      disabled={!canWritePets || processingPetId === row.id || loading}
                    >
                      {row.is_active ? "Inativar" : "Reativar"}
                    </Button>
                  </div>
                )
              }
            ]}
          />
      </CollapsibleCardSection>
    </div>
  );
}


