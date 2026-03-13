"use client";

import Link from "next/link";
import { CheckCircle2, PauseCircle, PlayCircle, RefreshCw, XCircle } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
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
  Select,
  Tabs,
  Textarea
} from "@/components/ui";
import { searchPackageOptions } from "@/lib/fk-autocomplete";
import {
  formatPackageBalanceSummary,
  groupCustomerPackageBalances,
  packageDisplayName,
  type CustomerPackageBalanceRow
} from "@/lib/package-balances";
import {
  loyaltyRuleAssignmentSource,
  loyaltyRulePlaceholderLabel,
  resolveEffectiveLoyaltyRule
} from "@/lib/loyalty";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./cliente-profile.module.css";

type TabKey = "resumo" | "pets" | "pacotes" | "fidelidade";
type CustomerPackageStatus = "active" | "paused" | "completed" | "cancelled";
type LoyaltyEntryType = "earn" | "redeem" | "expire" | "adjust";
type SupabaseRelation<T> = T | T[] | null;

interface CustomerProfileRow {
  id: string;
  full_name: string;
  document: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  loyalty_rule_id: string | null;
  is_active: boolean;
  created_at: string;
}

interface LoyaltyRuleRow {
  id: string;
  name: string;
  is_active: boolean;
  is_default: boolean;
  points_factor: number | string;
  redeem_percent_cap: number | string;
  redeem_value_per_point: number | string;
  expiration_days: number;
}

interface PetRow {
  id: string;
  name: string;
  species: string;
  birth_date: string | null;
  weight_kg: number | string | null;
  is_active: boolean;
}

interface PackageCatalogRow {
  id: string;
  name: string;
  code: string | null;
  validity_days: number | null;
}

interface CustomerPackageRow {
  id: string;
  package_id: string;
  pet_id: string | null;
  status: CustomerPackageStatus;
  assigned_at: string;
  start_date: string;
  expires_at: string | null;
  notes: string | null;
  packages: SupabaseRelation<{ name: string; code: string | null; total_price: number | string | null }>;
  pets: SupabaseRelation<{ name: string }>;
}

interface LoyaltyAccountRow {
  id: string;
  points_balance: number;
  lifetime_earned: number;
  lifetime_redeemed: number;
}

interface LoyaltyEntryRow {
  id: string;
  entry_type: LoyaltyEntryType;
  points_delta: number;
  reason: string | null;
  created_at: string;
}

interface ClienteProfileInitialData {
  customer: CustomerProfileRow;
  pets: PetRow[];
  packageCatalog: PackageCatalogRow[];
  customerPackages: CustomerPackageRow[];
  packageBalances: CustomerPackageBalanceRow[];
  loyaltyRules: LoyaltyRuleRow[];
  loyaltyAccount: LoyaltyAccountRow | null;
  loyaltyEntries: LoyaltyEntryRow[];
  initialErrorMessage?: string | null;
}

interface ClienteProfilePanelProps {
  clinicId: string;
  clinicName: string;
  currentUserId: string;
  customerId: string;
  initialCustomerName: string;
  canWriteCustomers: boolean;
  canReadPets: boolean;
  canWritePets: boolean;
  canManagePackages: boolean;
  canReadLoyalty: boolean;
  canManageLoyalty: boolean;
  initialData: ClienteProfileInitialData;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function toNumber(value: number | string | null | undefined) {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

function formatDate(value: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(parsed);
}

function formatDateTime(value: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(parsed);
}

function packageStatusLabel(status: CustomerPackageStatus) {
  if (status === "active") return "Ativo";
  if (status === "paused") return "Pausado";
  if (status === "completed") return "Concluído";
  return "Cancelado";
}

function packageStatusVariant(status: CustomerPackageStatus) {
  if (status === "active") return "green";
  if (status === "paused") return "orange";
  if (status === "completed") return "blue";
  return "red";
}

function entryLabel(type: LoyaltyEntryType) {
  if (type === "earn") return "Crédito";
  if (type === "redeem") return "Resgate";
  if (type === "expire") return "Expiração";
  return "Ajuste";
}

function todayDate() {
  return new Date().toISOString().slice(0, 10);
}

function isDuplicateKeyError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const value = error as { code?: string };
  return value.code === "23505";
}

export function ClienteProfilePanel({
  clinicId,
  clinicName,
  currentUserId,
  customerId,
  initialCustomerName,
  canWriteCustomers,
  canReadPets,
  canWritePets,
  canManagePackages,
  canReadLoyalty,
  canManageLoyalty,
  initialData
}: ClienteProfilePanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [tab, setTab] = useState<TabKey>("resumo");
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialData.initialErrorMessage ?? null
  );
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [processingPetId, setProcessingPetId] = useState<string | null>(null);
  const [processingPackageId, setProcessingPackageId] = useState<string | null>(null);
  const [customer, setCustomer] = useState<CustomerProfileRow | null>(initialData.customer);
  const [pets, setPets] = useState<PetRow[]>(initialData.pets);
  const [packageCatalog, setPackageCatalog] = useState<PackageCatalogRow[]>(initialData.packageCatalog);
  const [customerPackages, setCustomerPackages] = useState<CustomerPackageRow[]>(
    initialData.customerPackages
  );
  const [packageBalances, setPackageBalances] = useState<CustomerPackageBalanceRow[]>(
    initialData.packageBalances
  );
  const [loyaltyRules, setLoyaltyRules] = useState<LoyaltyRuleRow[]>(initialData.loyaltyRules);
  const [loyaltyAccount, setLoyaltyAccount] = useState<LoyaltyAccountRow | null>(
    initialData.loyaltyAccount
  );
  const [loyaltyEntries, setLoyaltyEntries] = useState<LoyaltyEntryRow[]>(initialData.loyaltyEntries);
  const [initialLoadSkipped, setInitialLoadSkipped] = useState(false);

  const [fullName, setFullName] = useState(initialCustomerName);
  const [document, setDocument] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [customerLoyaltyRuleId, setCustomerLoyaltyRuleId] = useState("");

  const [petName, setPetName] = useState("");
  const [petSpecies, setPetSpecies] = useState("Canino");
  const [petBirthDate, setPetBirthDate] = useState("");
  const [petWeight, setPetWeight] = useState("");

  const [selectedPackageId, setSelectedPackageId] = useState("");
  const [selectedPackageLabel, setSelectedPackageLabel] = useState("");
  const [selectedPackagePetId, setSelectedPackagePetId] = useState("");
  const [packageStartDate, setPackageStartDate] = useState(todayDate());
  const [packageExpiresAt, setPackageExpiresAt] = useState("");
  const [packageNotes, setPackageNotes] = useState("");

  const loadData = useCallback(
    async (showRefresh: boolean) => {
      if (!supabase) return;
      if (showRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMessage(null);
      const petsPromise =
        canReadPets || canWritePets
          ? supabase.from("pets").select("id, name, species, birth_date, weight_kg, is_active").eq("clinic_id", clinicId).eq("customer_id", customerId).order("created_at", { ascending: false })
          : Promise.resolve({ data: [] as PetRow[], error: null });
      const [
        customerResult,
        petsResult,
        packageCatalogResult,
        customerPackagesResult,
        packageBalancesResult,
        loyaltyAccountResult,
        loyaltyRulesResult
      ] = await Promise.all([
        supabase.from("customers").select("id, full_name, document, email, phone, notes, loyalty_rule_id, is_active, created_at").eq("clinic_id", clinicId).eq("id", customerId).maybeSingle(),
        petsPromise,
        supabase.from("packages").select("id, name, code, validity_days").eq("clinic_id", clinicId).eq("is_active", true).order("name", { ascending: true }),
        supabase.from("customer_packages").select("id, package_id, pet_id, status, assigned_at, start_date, expires_at, notes, packages(name, code, total_price), pets!customer_packages_pet_clinic_fk(name)").eq("clinic_id", clinicId).eq("customer_id", customerId).order("assigned_at", { ascending: false }),
        supabase.rpc("list_customer_package_balances", {
          p_clinic_id: clinicId,
          p_customer_id: customerId,
          p_pet_id: null
        }),
        canReadLoyalty ? supabase.from("loyalty_accounts").select("id, points_balance, lifetime_earned, lifetime_redeemed").eq("clinic_id", clinicId).eq("customer_id", customerId).maybeSingle() : Promise.resolve({ data: null, error: null }),
        canReadLoyalty || canManageLoyalty
          ? supabase.from("loyalty_rules").select("id, name, is_active, is_default, points_factor, redeem_percent_cap, redeem_value_per_point, expiration_days").eq("clinic_id", clinicId).order("is_default", { ascending: false }).order("name", { ascending: true })
          : Promise.resolve({ data: [] as LoyaltyRuleRow[], error: null })
      ]);
      if (customerResult.error || !customerResult.data) {
        setErrorMessage("Não foi possível carregar os dados do cliente.");
        setLoading(false);
        setRefreshing(false);
        return;
      }
      setCustomer(customerResult.data as CustomerProfileRow);
      setPets((petsResult.data ?? []) as PetRow[]);
      setPackageCatalog((packageCatalogResult.data ?? []) as PackageCatalogRow[]);
      setCustomerPackages((customerPackagesResult.data ?? []) as CustomerPackageRow[]);
      setPackageBalances((packageBalancesResult.data ?? []) as CustomerPackageBalanceRow[]);
      setLoyaltyRules((loyaltyRulesResult.data ?? []) as LoyaltyRuleRow[]);
      setLoyaltyAccount((loyaltyAccountResult.data ?? null) as LoyaltyAccountRow | null);
      if (canReadLoyalty && loyaltyAccountResult.data?.id) {
        const { data: ledgerData } = await supabase.from("loyalty_ledger").select("id, entry_type, points_delta, reason, created_at").eq("clinic_id", clinicId).eq("loyalty_account_id", loyaltyAccountResult.data.id).order("created_at", { ascending: false }).limit(10);
        setLoyaltyEntries((ledgerData ?? []) as LoyaltyEntryRow[]);
      } else {
        setLoyaltyEntries([]);
      }
      setLoading(false);
      setRefreshing(false);
    },
    [canManageLoyalty, canReadLoyalty, canReadPets, canWritePets, clinicId, customerId, supabase]
  );

  useEffect(() => {
    if (!initialLoadSkipped) {
      setInitialLoadSkipped(true);
      return;
    }

    void loadData(false);
  }, [initialLoadSkipped, loadData]);

  useEffect(() => {
    if (!customer) return;
    setFullName(customer.full_name);
    setDocument(customer.document ?? "");
    setEmail(customer.email ?? "");
    setPhone(customer.phone ?? "");
    setNotes(customer.notes ?? "");
    setCustomerLoyaltyRuleId(customer.loyalty_rule_id ?? "");
  }, [customer]);

  const packageAutocompleteOptions = useMemo(
    () =>
      packageCatalog.map((pkg) => ({
        value: pkg.id,
        label: `${pkg.name}${pkg.code ? ` (${pkg.code})` : ""}`
      })),
    [packageCatalog]
  );

  const petSelectOptions = useMemo(
    () => [
      { value: "", label: "Sem vínculo exclusivo" },
      ...pets
        .filter((pet) => pet.is_active)
        .map((pet) => ({ value: pet.id, label: pet.name }))
    ],
    [pets]
  );

  const groupedPackageBalances = useMemo(
    () => groupCustomerPackageBalances(packageBalances),
    [packageBalances]
  );

  const loyaltyRuleSelectOptions = useMemo(
    () => [
      {
        value: "",
        label: loyaltyRulePlaceholderLabel(loyaltyRules)
      },
      ...loyaltyRules.map((rule) => ({
        value: rule.id,
        label: rule.is_active ? rule.name : `${rule.name} (inativa)`
      }))
    ],
    [loyaltyRules]
  );

  const effectiveLoyaltyRule = useMemo(
    () =>
      resolveEffectiveLoyaltyRule(
        canManageLoyalty ? customerLoyaltyRuleId : customer?.loyalty_rule_id,
        loyaltyRules
      ),
    [canManageLoyalty, customer?.loyalty_rule_id, customerLoyaltyRuleId, loyaltyRules]
  );

  const effectiveLoyaltyRuleSource = useMemo(
    () =>
      loyaltyRuleAssignmentSource(
        canManageLoyalty ? customerLoyaltyRuleId : customer?.loyalty_rule_id,
        loyaltyRules
      ),
    [canManageLoyalty, customer?.loyalty_rule_id, customerLoyaltyRuleId, loyaltyRules]
  );
  const loadPackageOptions = useCallback(
    async (term: string) => {
      if (!supabase) return [];
      return searchPackageOptions(supabase, clinicId, term);
    },
    [clinicId, supabase]
  );

  async function saveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!canWriteCustomers || !supabase || !customer) return;
    if (fullName.trim().length < 3) {
      setErrorMessage("Nome do cliente precisa ter pelo menos 3 caracteres.");
      return;
    }
    const { error } = await supabase.from("customers").update({ full_name: fullName.trim(), document: document.trim() || null, email: email.trim().toLowerCase() || null, phone: phone.trim() || null, notes: notes.trim() || null, loyalty_rule_id: canManageLoyalty ? customerLoyaltyRuleId || null : customer.loyalty_rule_id }).eq("clinic_id", clinicId).eq("id", customer.id);
    if (error) {
      setErrorMessage("Não foi possível atualizar o cliente.");
      return;
    }
    setSuccessMessage("Dados do cliente atualizados.");
    await loadData(true);
  }

  async function createPet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!canWritePets || !supabase) return;
    if (petName.trim().length < 2) {
      setErrorMessage("Nome do pet precisa ter pelo menos 2 caracteres.");
      return;
    }
    const weight = petWeight.trim() ? Number(petWeight.replace(",", ".")) : null;
    if (weight !== null && (!Number.isFinite(weight) || weight <= 0)) {
      setErrorMessage("Peso inválido.");
      return;
    }
    const { error } = await supabase.from("pets").insert({ clinic_id: clinicId, customer_id: customerId, name: petName.trim(), species: petSpecies.trim(), birth_date: petBirthDate || null, weight_kg: weight, created_by: currentUserId });
    if (error) {
      setErrorMessage("Não foi possível cadastrar o pet.");
      return;
    }
    setPetName("");
    setPetSpecies("Canino");
    setPetBirthDate("");
    setPetWeight("");
    setSuccessMessage("Pet cadastrado com sucesso.");
    await loadData(true);
  }

  async function togglePetStatus(pet: PetRow) {
    if (!canWritePets || !supabase) return;
    setProcessingPetId(pet.id);
    const nextStatus = !pet.is_active;
    const { error } = await supabase.from("pets").update({ is_active: nextStatus, deleted_at: nextStatus ? null : new Date().toISOString() }).eq("clinic_id", clinicId).eq("id", pet.id);
    setProcessingPetId(null);
    if (error) return;
    setSuccessMessage(nextStatus ? "Pet reativado." : "Pet inativado.");
    await loadData(true);
  }

  async function assignPackage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!canManagePackages || !supabase) return;
    if (!selectedPackageId) {
      setErrorMessage("Selecione um pacote.");
      return;
    }
    const selected = packageCatalog.find((item) => item.id === selectedPackageId) ?? null;
    const defaultExpires = selected?.validity_days ? (() => { const date = new Date(`${packageStartDate}T00:00:00`); date.setDate(date.getDate() + selected.validity_days); return date.toISOString().slice(0, 10); })() : null;
    const { error } = await supabase.from("customer_packages").insert({ clinic_id: clinicId, customer_id: customerId, package_id: selectedPackageId, pet_id: selectedPackagePetId || null, status: "active", start_date: packageStartDate || todayDate(), expires_at: packageExpiresAt || defaultExpires, notes: packageNotes.trim() || null, created_by: currentUserId });
    if (error && isDuplicateKeyError(error)) {
      setErrorMessage("Este pacote já está ativo ou pausado para o cliente.");
      return;
    }
    if (error) {
      setErrorMessage("Não foi possível vincular o pacote.");
      return;
    }
    setSelectedPackageId("");
    setSelectedPackageLabel("");
    setSelectedPackagePetId("");
    setPackageStartDate(todayDate());
    setPackageExpiresAt("");
    setPackageNotes("");
    setSuccessMessage("Pacote vinculado com sucesso.");
    await loadData(true);
  }

  async function changePackageStatus(id: string, status: CustomerPackageStatus) {
    if (!canManagePackages || !supabase) return;
    setProcessingPackageId(id);
    const payload = { status, completed_at: status === "completed" ? new Date().toISOString() : null, cancelled_at: status === "cancelled" ? new Date().toISOString() : null };
    const { error } = await supabase.from("customer_packages").update(payload).eq("clinic_id", clinicId).eq("id", id);
    setProcessingPackageId(null);
    if (error) return;
    setSuccessMessage("Status do pacote atualizado.");
    await loadData(true);
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Cadastros", "Clientes", "Perfil"]}
        title={customer?.full_name ?? initialCustomerName}
        description={`Visão completa do cliente na ${clinicName}.`}
        actions={
          <div className={styles.headerActions}>
            <Link href="/clientes" className="ui-button secondary">
              Voltar para clientes
            </Link>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadData(true)}
              disabled={loading || refreshing}
            >
              <RefreshCw size={15} className={refreshing ? styles.spin : undefined} /> Atualizar
            </Button>
          </div>
        }
      />

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      {successMessage ? <p className={styles.success}>{successMessage}</p> : null}

      <section className={styles.kpiGrid}>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Pets vinculados</p>
          <p className={styles.kpiValue}>{pets.length}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Pacotes do cliente</p>
          <p className={styles.kpiValue}>{customerPackages.length}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Saldo fidelidade</p>
          <p className={styles.kpiValue}>
            {canReadLoyalty ? String(loyaltyAccount?.points_balance ?? 0) : "-"}
          </p>
        </article>
      </section>

      <Tabs
        value={tab}
        onChange={(value) => setTab(value as TabKey)}
        options={[
          { value: "resumo", label: "Resumo" },
          { value: "pets", label: "Pets" },
          { value: "pacotes", label: "Pacotes" },
          { value: "fidelidade", label: "Fidelidade" }
        ]}
      />

      {tab === "resumo" ? (
        <Card>
          <CardHeader title="Dados do cliente" description="Atualize cadastro e contato." />
          <CardBody>
            <form className={styles.formGrid} onSubmit={saveCustomer}>
              <Input id="profile-name" label="Nome completo" helpText="Nome principal do tutor." value={fullName} onChange={(event) => setFullName(event.target.value)} required />
              <Input id="profile-document" label="CPF" helpText="CPF do tutor." mask="cpf" value={document} onChange={(event) => setDocument(event.target.value)} placeholder="000.000.000-00" />
              <Input id="profile-phone" type="tel" label="Telefone" helpText="Contato principal para retorno." mask="phone" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="(00) 00000-0000" />
              <Input id="profile-email" label="E-mail" type="email" helpText="Contato secundário para comunicações." value={email} onChange={(event) => setEmail(event.target.value)} />
              {canManageLoyalty ? (
                <Select
                  id="profile-loyalty-rule"
                  label="Regra de fidelidade"
                  helpText="Deixe vazio para usar a regra padrão da clínica ou escolha uma regra específica para este cliente."
                  value={customerLoyaltyRuleId}
                  onChange={(event) => setCustomerLoyaltyRuleId(event.target.value)}
                  options={loyaltyRuleSelectOptions}
                />
              ) : null}
              <Textarea id="profile-notes" label="Observações" helpText="Anotações relevantes para a equipe." value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} />
              <div className={styles.formActions}>
                <Button type="submit" disabled={!canWriteCustomers || loading}>
                  Salvar cliente
                </Button>
                {!canWriteCustomers ? <span className={styles.muted}>Sem permissão `customers.write`</span> : null}
              </div>
            </form>
            <div className={styles.statusLine}>
              <Badge variant={customer?.is_active ? "green" : "red"}>
                {customer?.is_active ? "Cliente ativo" : "Cliente inativo"}
              </Badge>
              <span className={styles.muted}>Criado em {formatDateTime(customer?.created_at ?? null)}</span>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {tab === "pets" ? (
        <>
          {canWritePets ? (
            <Card>
              <CardHeader title="Cadastrar pet deste cliente" description="Cadastro rápido no próprio perfil." />
              <CardBody>
                <form className={styles.formGrid} onSubmit={createPet}>
                  <Input id="profile-pet-name" label="Nome do pet" helpText="Nome principal de atendimento." value={petName} onChange={(event) => setPetName(event.target.value)} required />
                  <Select id="profile-pet-species" label="Espécie" helpText="Espécie para protocolos clínicos." value={petSpecies} onChange={(event) => setPetSpecies(event.target.value)} options={[{ value: "Canino", label: "Canino" }, { value: "Felino", label: "Felino" }, { value: "Ave", label: "Ave" }, { value: "Roedor", label: "Roedor" }, { value: "Réptil", label: "Réptil" }, { value: "Outro", label: "Outro" }]} />
                  <Input id="profile-pet-birth" type="date" label="Nascimento" helpText="Data estimada ou exata do pet." value={petBirthDate} onChange={(event) => setPetBirthDate(event.target.value)} />
                  <Input id="profile-pet-weight" label="Peso (kg)" helpText="Peso atual para dosagens e evolução." value={petWeight} onChange={(event) => setPetWeight(event.target.value)} />
                  <div className={styles.formActions}>
                    <Button type="submit" disabled={loading}>Cadastrar pet</Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader title="Pets vinculados" description="Lista completa dos pets deste cliente." />
            <CardBody>
              <DataTable
                data={pets}
                totalLabel={`${pets.length} pet(s)`}
                emptyMessage={loading ? "Carregando pets..." : "Nenhum pet vinculado."}
                columns={[
                  { key: "name", header: "Pet" },
                  { key: "species", header: "Espécie" },
                  { key: "birth_date", header: "Nascimento", render: (row) => formatDate(row.birth_date) },
                  { key: "weight_kg", header: "Peso", render: (row) => (row.weight_kg ? `${toNumber(row.weight_kg)} kg` : "-") },
                  { key: "is_active", header: "Status", render: (row) => <Badge variant={row.is_active ? "green" : "red"}>{row.is_active ? "Ativo" : "Inativo"}</Badge> },
                  {
                    key: "id",
                    header: "Ações",
                    render: (row) =>
                      canWritePets ? (
                        <Button type="button" size="sm" variant={row.is_active ? "danger" : "secondary"} onClick={() => void togglePetStatus(row)} disabled={processingPetId === row.id}>
                          {row.is_active ? "Inativar" : "Reativar"}
                        </Button>
                      ) : (
                        <span className={styles.muted}>Sem ação</span>
                      )
                  }
                ]}
              />
            </CardBody>
          </Card>
        </>
      ) : null}

      {tab === "pacotes" ? (
        <>
          {canManagePackages ? (
            <Card>
              <CardHeader title="Vincular pacote" description="Gerencie pacotes contratados por este cliente." />
              <CardBody>
                <form className={styles.formGrid} onSubmit={assignPackage}>
                  <AutocompleteSelect id="profile-package-id" label="Pacote" helpText="Selecione um pacote ativo para vincular ao cliente." value={selectedPackageId} selectedLabel={selectedPackageLabel} onSelectedLabelChange={setSelectedPackageLabel} onChange={setSelectedPackageId} options={packageAutocompleteOptions} onSearch={loadPackageOptions} placeholder="Digite o nome do pacote" required />
                  <Select
                    id="profile-package-pet"
                    label="Pet vinculado"
                    helpText="Opcional. Se definido, apenas este pet poderá consumir o pacote."
                    value={selectedPackagePetId}
                    onChange={(event) => setSelectedPackagePetId(event.target.value)}
                    options={petSelectOptions}
                  />
                  <Input id="profile-package-start" type="date" label="Início" helpText="Data de início da vigência." value={packageStartDate} onChange={(event) => setPackageStartDate(event.target.value)} required />
                  <Input id="profile-package-expires" type="date" label="Vencimento" helpText="Opcional. Se vazio, o sistema calcula pela validade do pacote." value={packageExpiresAt} onChange={(event) => setPackageExpiresAt(event.target.value)} />
                  <Textarea id="profile-package-notes" label="Observações" helpText="Condições comerciais e detalhes da contratação." value={packageNotes} onChange={(event) => setPackageNotes(event.target.value)} rows={3} />
                  <div className={styles.formActions}>
                    <Button type="submit" disabled={loading}>Vincular pacote</Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          ) : (
            <Card>
              <CardHeader title="Pacotes do cliente" description="Seu perfil não tem permissão para editar pacotes." />
            </Card>
          )}

            <Card>
              <CardHeader title="Saldo dos pacotes" description="Acompanhe o que ainda resta de cada pacote por pet." />
              <CardBody>
                <DataTable
                  data={groupedPackageBalances}
                  totalLabel={`${groupedPackageBalances.length} pacote(s) com saldo`}
                  emptyMessage={loading ? "Carregando saldos..." : "Nenhum saldo disponível."}
                  columns={[
                    {
                      key: "customerPackageId",
                      header: "Pacote",
                      render: (row) => packageDisplayName(row)
                    },
                    {
                      key: "petName",
                      header: "Pet",
                      render: (row) => row.petName ?? "Cliente"
                    },
                    {
                      key: "items",
                      header: "Saldo restante",
                      render: (row) => formatPackageBalanceSummary(row)
                    }
                  ]}
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Histórico de pacotes" description="Acompanhe status e vigência dos pacotes contratados." />
              <CardBody>
                <DataTable
                  data={customerPackages}
                totalLabel={`${customerPackages.length} pacote(s)`}
                emptyMessage={loading ? "Carregando pacotes..." : "Nenhum pacote contratado."}
                columns={[
                  {
                    key: "packages",
                    header: "Pacote",
                    render: (row) => {
                      const pkg = firstRelationItem(row.packages);
                      return pkg ? `${pkg.name}${pkg.code ? ` (${pkg.code})` : ""}` : row.package_id;
                    }
                  },
                  { key: "status", header: "Status", render: (row) => <Badge variant={packageStatusVariant(row.status)}>{packageStatusLabel(row.status)}</Badge> },
                  {
                    key: "pet_id",
                    header: "Pet",
                    render: (row) => firstRelationItem(row.pets)?.name ?? "Cliente"
                  },
                  { key: "start_date", header: "Início", render: (row) => formatDate(row.start_date) },
                  { key: "expires_at", header: "Vencimento", render: (row) => formatDate(row.expires_at) },
                  {
                    key: "id",
                    header: "Ações",
                    render: (row) =>
                      canManagePackages ? (
                        <div className={styles.actionsInline}>
                          {row.status === "active" ? (
                            <>
                              <Button type="button" size="sm" variant="secondary" onClick={() => void changePackageStatus(row.id, "paused")} disabled={processingPackageId === row.id}><PauseCircle size={14} /> Pausar</Button>
                              <Button type="button" size="sm" variant="secondary" onClick={() => void changePackageStatus(row.id, "completed")} disabled={processingPackageId === row.id}><CheckCircle2 size={14} /> Concluir</Button>
                              <Button type="button" size="sm" variant="danger" onClick={() => void changePackageStatus(row.id, "cancelled")} disabled={processingPackageId === row.id}><XCircle size={14} /> Cancelar</Button>
                            </>
                          ) : null}
                          {row.status === "paused" ? (
                            <>
                              <Button type="button" size="sm" variant="secondary" onClick={() => void changePackageStatus(row.id, "active")} disabled={processingPackageId === row.id}><PlayCircle size={14} /> Reativar</Button>
                              <Button type="button" size="sm" variant="danger" onClick={() => void changePackageStatus(row.id, "cancelled")} disabled={processingPackageId === row.id}><XCircle size={14} /> Cancelar</Button>
                            </>
                          ) : null}
                          {row.status === "completed" || row.status === "cancelled" ? <span className={styles.muted}>Sem ações</span> : null}
                        </div>
                      ) : (
                        <span className={styles.muted}>Sem ação</span>
                      )
                  }
                ]}
              />
            </CardBody>
          </Card>
        </>
      ) : null}

      {tab === "fidelidade" ? (
        canReadLoyalty ? (
          <>
            <Card>
              <CardHeader
                title="Resumo de fidelidade"
                description="Saldo, regra em uso e acumulados deste cliente."
              />
              <CardBody>
                <section className={styles.kpiGrid}>
                  <article className={styles.kpiCard}>
                    <p className={styles.kpiLabel}>Saldo</p>
                    <p className={styles.kpiValue}>{loyaltyAccount?.points_balance ?? 0}</p>
                  </article>
                  <article className={styles.kpiCard}>
                    <p className={styles.kpiLabel}>Total acumulado</p>
                    <p className={styles.kpiValue}>{loyaltyAccount?.lifetime_earned ?? 0}</p>
                  </article>
                  <article className={styles.kpiCard}>
                    <p className={styles.kpiLabel}>Total resgatado</p>
                    <p className={styles.kpiValue}>{loyaltyAccount?.lifetime_redeemed ?? 0}</p>
                  </article>
                </section>
                <div className={styles.statusLine}>
                  <Badge
                    variant={
                      effectiveLoyaltyRule
                        ? effectiveLoyaltyRuleSource === "direct"
                          ? "green"
                          : "blue"
                        : "red"
                    }
                  >
                    {effectiveLoyaltyRule
                      ? effectiveLoyaltyRuleSource === "direct"
                        ? `Regra própria: ${effectiveLoyaltyRule.name}`
                        : `Regra padrão: ${effectiveLoyaltyRule.name}`
                      : "Sem regra ativa"}
                  </Badge>
                  {effectiveLoyaltyRule ? (
                    <span className={styles.muted}>
                      {toNumber(effectiveLoyaltyRule.points_factor)} pt/R$ 1,00, resgate até{" "}
                      {toNumber(effectiveLoyaltyRule.redeem_percent_cap)}% e desconto de{" "}
                      {toNumber(effectiveLoyaltyRule.redeem_value_per_point).toFixed(2)} por ponto.
                    </span>
                  ) : (
                    <span className={styles.muted}>
                      Configure uma regra padrão ativa para o cliente começar a acumular e resgatar pontos.
                    </span>
                  )}
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Histórico de pontos" description="Últimos lançamentos de fidelidade." />
              <CardBody>
                <DataTable
                  data={loyaltyEntries}
                  totalLabel={`${loyaltyEntries.length} lançamento(s)`}
                  emptyMessage={loading ? "Carregando fidelidade..." : "Sem lançamentos de fidelidade."}
                  columns={[
                    { key: "entry_type", header: "Tipo", render: (row) => entryLabel(row.entry_type) },
                    { key: "points_delta", header: "Pontos" },
                    { key: "reason", header: "Motivo", render: (row) => row.reason ?? "-" },
                    { key: "created_at", header: "Data", render: (row) => formatDateTime(row.created_at) }
                  ]}
                />
              </CardBody>
            </Card>
          </>
        ) : (
          <Card>
            <CardHeader title="Fidelidade" description="Sem permissão para visualizar fidelidade deste cliente." />
          </Card>
        )
      ) : null}
    </div>
  );
}
