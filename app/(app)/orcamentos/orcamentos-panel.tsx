"use client";

import {
  CheckCircle2,
  Download,
  Mail,
  MessageCircle,
  RefreshCw,
  Send,
  Trash2,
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
  Drawer,
  EmptyState,
  Input,
  MobilePageActions,
  Modal,
  Select,
  Tabs,
  Textarea
} from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import {
  searchCatalogItemOptions,
  searchCustomerOptions,
  searchPackageOptions,
  searchPetOptions,
  searchVaccinationOptions
} from "@/lib/fk-autocomplete";
import {
  isCatalogBackedQuoteItemType,
  type CatalogKind,
  type GroomingCatalogKind
} from "@/lib/catalog";
import {
  loyaltyRuleAssignmentSource,
  resolveEffectiveLoyaltyRule
} from "@/lib/loyalty";
import type { QuotePdfLayout } from "@/lib/pdf-export";
import { buildQuoteShareMessage, buildQuoteEmailSubject } from "@/lib/quote-sharing";
import { useViewportMatch } from "@/lib/use-viewport-match";
import styles from "./orcamentos.module.css";

type QuoteStatus = "draft" | "sent" | "approved" | "rejected" | "converted";
type QuoteItemType = "product" | "service" | "grooming" | "package" | "vaccine" | "reward";
type QuoteShareChannel = "whatsapp" | "email";
type QuotesViewTab = "consultar" | "criar";
type SupabaseRelation<T> = T | T[] | null;

interface CustomerRelation {
  full_name: string | null;
  email: string | null;
  phone: string | null;
}

interface PetRelation {
  name: string | null;
}

interface QuoteSnapshotClinic {
  name?: string | null;
  legalName?: string | null;
  taxId?: string | null;
  email?: string | null;
  phone?: string | null;
  whatsappPhone?: string | null;
  website?: string | null;
  address?: string | null;
  quoteTerms?: string | null;
  quoteFooter?: string | null;
}

interface QuoteSnapshotCustomer {
  fullName?: string | null;
  document?: string | null;
  email?: string | null;
  phone?: string | null;
}

interface QuoteSnapshotPet {
  name?: string | null;
  species?: string | null;
}

interface QuoteContextSnapshot {
  clinic?: QuoteSnapshotClinic | null;
  customer?: QuoteSnapshotCustomer | null;
  pet?: QuoteSnapshotPet | null;
}

interface ResolvedQuoteContext {
  clinicName: string;
  clinicLegalName: string;
  clinicTaxId: string;
  clinicEmail: string;
  clinicPhone: string;
  clinicWhatsappPhone: string;
  clinicWebsite: string;
  clinicAddress: string;
  quoteTerms: string;
  quoteFooter: string;
  customerName: string;
  customerDocument: string;
  customerEmail: string;
  customerPhone: string;
  petName: string;
  petSpecies: string;
}

interface QuoteRow {
  id: string;
  quote_number: number | null;
  title: string | null;
  customer_id: string;
  pet_id: string | null;
  status: QuoteStatus;
  subtotal: number | string | null;
  discount_total: number | string | null;
  loyalty_discount: number | string | null;
  total: number | string | null;
  notes: string | null;
  expires_at: string | null;
  sent_at: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  converted_at: string | null;
  context_snapshot: QuoteContextSnapshot | null;
  created_at: string;
  updated_at: string;
  customers: SupabaseRelation<CustomerRelation>;
  pets: SupabaseRelation<PetRelation>;
}

interface QuoteBaseRow {
  id: string;
  quote_number: number | null;
  title?: string | null;
  customer_id: string;
  pet_id?: string | null;
  status: string;
  subtotal: number | string | null;
  discount_total: number | string | null;
  loyalty_discount: number | string | null;
  total: number | string | null;
  notes?: string | null;
  expires_at?: string | null;
  sent_at?: string | null;
  approved_at?: string | null;
  rejected_at?: string | null;
  rejection_reason?: string | null;
  converted_at?: string | null;
  context_snapshot?: unknown;
  created_at: string;
  updated_at: string;
}

interface CatalogRelation {
  name: string;
  kind: CatalogKind;
  grooming_service_kind: GroomingCatalogKind | null;
  sku: string | null;
}

interface PackageRelation {
  name: string;
  code: string | null;
}

interface VaccinationRelation {
  vaccine_name: string;
  dose: string | null;
}

interface QuoteItemRow {
  id: string;
  item_type: QuoteItemType;
  description: string;
  quantity: number | string;
  unit_price: number | string;
  item_discount: number | string;
  line_total: number | string;
  catalog_item_id: string | null;
  package_id: string | null;
  vaccination_id: string | null;
  catalog_items: SupabaseRelation<CatalogRelation>;
  packages: SupabaseRelation<PackageRelation>;
  vaccinations: SupabaseRelation<VaccinationRelation>;
}

interface QuoteItemBaseRow {
  id: string;
  item_type: string;
  description: string;
  quantity: number | string;
  unit_price: number | string;
  item_discount: number | string;
  line_total: number | string | null;
  catalog_item_id?: string | null;
  package_id?: string | null;
  vaccination_id?: string | null;
}

interface CatalogLookupRow {
  id: string;
  name: string;
  kind: CatalogKind;
  grooming_service_kind: GroomingCatalogKind | null;
  sku: string | null;
}

interface PackageLookupRow {
  id: string;
  name: string;
  code: string | null;
}

interface VaccinationLookupRow {
  id: string;
  vaccine_name: string;
  dose: string | null;
}

interface QuoteShareRow {
  id: string;
  channel: QuoteShareChannel;
  recipient: string;
  delivery_status: string;
  message: string | null;
  sent_at: string;
}

interface LoyaltyAccountRow {
  id: string;
  points_balance: number;
  lifetime_earned: number;
  lifetime_redeemed: number;
}

interface LoyaltyRedemptionRow {
  id: string;
  points_spent: number;
  monetary_discount: number;
  status: string;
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
}

interface ClinicQuoteSettings {
  name: string | null;
  legal_name: string | null;
  tax_id: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  whatsapp_phone: string | null;
  address_street: string | null;
  address_number: string | null;
  address_complement: string | null;
  address_district: string | null;
  address_city: string | null;
  address_state: string | null;
  address_zip: string | null;
  logo_url: string | null;
  quote_terms: string | null;
  quote_footer: string | null;
  default_quote_validity_days: number | null;
}

interface OrcamentosPanelProps {
  clinicId: string;
  clinicName: string;
  currentUserId: string;
  currentUserEmail: string;
  currentUserName: string;
  currentUserRoleName: string;
  canWriteQuotes: boolean;
  canConvertQuotes: boolean;
  canUseLoyalty: boolean;
  initialQuoteId?: string | null;
  initialPanelMode?: "view" | "edit" | null;
  initialTab?: QuotesViewTab;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value;
}

function uniqueIds(values: Array<string | null | undefined>) {
  return Array.from(
    new Set(
      values
        .map((value) => value?.trim())
        .filter((value): value is string => Boolean(value))
    )
  );
}

function parseQuoteStatus(value: string): QuoteStatus {
  if (value === "draft") return "draft";
  if (value === "sent") return "sent";
  if (value === "approved") return "approved";
  if (value === "rejected") return "rejected";
  if (value === "converted") return "converted";
  return "draft";
}

function parseQuoteItemType(value: string): QuoteItemType {
  if (value === "product") return "product";
  if (value === "service") return "service";
  if (value === "grooming") return "grooming";
  if (value === "package") return "package";
  if (value === "vaccine") return "vaccine";
  if (value === "reward") return "reward";
  return "reward";
}

function toNumber(value: number | string | null | undefined) {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  }).format(value);
}

function formatDate(value: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short"
  }).format(parsed);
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

function statusLabel(status: QuoteStatus) {
  if (status === "draft") return "Rascunho";
  if (status === "sent") return "Enviado";
  if (status === "approved") return "Aceito";
  if (status === "rejected") return "Rejeitado";
  return "Convertido";
}

function statusVariant(status: QuoteStatus) {
  if (status === "draft") return "gray";
  if (status === "sent") return "blue";
  if (status === "approved" || status === "converted") return "green";
  return "red";
}

function canDeleteQuote(status: QuoteStatus) {
  return status === "draft" || status === "sent" || status === "rejected";
}

function itemTypeLabel(type: QuoteItemType) {
  if (type === "product") return "Produto";
  if (type === "grooming") return "Banho e Tosa";
  if (type === "service") return "Serviço";
  if (type === "package") return "Pacote";
  if (type === "vaccine") return "Vacina";
  return "Fidelidade";
}

interface QuoteItemTypeConfig {
  label: string;
  stepHint: string;
  referenceLabel: string;
  referencePlaceholder: string;
  descriptionPlaceholder: string;
  quantityHelp: string;
}

const ITEM_TYPE_ORDER: QuoteItemType[] = [
  "service",
  "grooming",
  "product",
  "package",
  "vaccine",
  "reward"
];

function itemTypeConfig(type: QuoteItemType): QuoteItemTypeConfig {
  if (type === "product") {
    return {
      label: "Produto",
      stepHint: "Busque o produto do catálogo e ajuste quantidade/preço.",
      referenceLabel: "Produto",
      referencePlaceholder: "Digite para buscar produto",
      descriptionPlaceholder: "Descrição opcional para o PDF (se vazio, usa o nome do produto).",
      quantityHelp: "Quantidade de unidades vendidas."
    };
  }

  if (type === "service") {
    return {
      label: "Serviço",
      stepHint: "Busque o serviço no catálogo e ajuste preço/desconto.",
      referenceLabel: "Serviço",
      referencePlaceholder: "Digite para buscar serviço",
      descriptionPlaceholder: "Descrição opcional para o PDF (se vazio, usa o nome do serviço).",
      quantityHelp: "Quantidade de sessões/procedimentos."
    };
  }

  if (type === "grooming") {
    return {
      label: "Banho e Tosa",
      stepHint: "Busque o item de Banho e Tosa no catálogo e ajuste preço/desconto.",
      referenceLabel: "Banho e Tosa",
      referencePlaceholder: "Digite para buscar item de banho e tosa",
      descriptionPlaceholder:
        "Descrição opcional para o PDF (se vazio, usa o nome do item de Banho e Tosa).",
      quantityHelp: "Quantidade de atendimentos ou composições."
    };
  }

  if (type === "package") {
    return {
      label: "Pacote",
      stepHint: "Selecione o pacote comercial já cadastrado.",
      referenceLabel: "Pacote",
      referencePlaceholder: "Digite para buscar pacote",
      descriptionPlaceholder: "Descrição opcional para o PDF (se vazio, usa o nome do pacote).",
      quantityHelp: "Normalmente 1 por venda de pacote."
    };
  }

  if (type === "vaccine") {
    return {
      label: "Vacina",
      stepHint: "Selecione a vacina vinculada ao cliente/pet do orçamento.",
      referenceLabel: "Vacina",
      referencePlaceholder: "Digite para buscar vacina",
      descriptionPlaceholder: "Descrição opcional para o PDF (se vazio, usa vacina e dose).",
      quantityHelp: "Normalmente 1 por aplicação."
    };
  }

  return {
    label: "Fidelidade",
    stepHint: "Use para benefício manual sem vínculo (ex.: cortesia).",
    referenceLabel: "Vínculo",
    referencePlaceholder: "Não se aplica",
    descriptionPlaceholder: "Descreva o benefício de fidelidade exibido no PDF.",
    quantityHelp: "Quantidade do benefício."
  };
}

function shareChannelLabel(channel: QuoteShareChannel) {
  return channel === "whatsapp" ? "WhatsApp" : "E-mail";
}

function shareDeliveryLabel(status: string) {
  if (status === "queued") return "Na fila";
  if (status === "failed") return "Falhou";
  return "Enviado";
}

function toNullableString(value: string) {
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function parseNonNegativeAmount(value: string) {
  const normalized = value.replace(",", ".").trim();
  if (!normalized) return 0;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

function normalizeWhatsappPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("55")) return digits;
  if (digits.length >= 10 && digits.length <= 11) {
    return `55${digits}`;
  }
  return digits;
}

function buildDefaultExpiryDate(defaultDays: number | null) {
  const days = defaultDays && defaultDays > 0 ? defaultDays : 7;
  const date = new Date();
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function quoteNumberLabel(quote: QuoteRow) {
  return quote.quote_number ? `#${quote.quote_number}` : quote.id.slice(0, 8);
}

function sanitizeFilenamePart(value: string | null | undefined, fallback: string) {
  const normalized = value
    ?.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized && normalized.length > 0 ? normalized : fallback;
}

function buildExportDateFilenamePart(date = new Date()) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function resolveQuoteItemName(item: QuoteItemRow) {
  if (item.description.trim()) {
    return item.description;
  }

  if (isCatalogBackedQuoteItemType(item.item_type)) {
    return firstRelationItem(item.catalog_items)?.name ?? item.description;
  }
  if (item.item_type === "package") {
    return firstRelationItem(item.packages)?.name ?? item.description;
  }
  if (item.item_type === "vaccine") {
    const vaccine = firstRelationItem(item.vaccinations);
    if (!vaccine) return item.description;
    const dose = vaccine.dose ? ` - ${vaccine.dose}` : "";
    return `${vaccine.vaccine_name}${dose}`;
  }
  return item.description;
}

function normalizeDisplayValue(value: string | null | undefined, fallback = "-") {
  const normalized = value?.trim();
  return normalized && normalized.length > 0 ? normalized : fallback;
}

function normalizeOptionalValue(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized && normalized.length > 0 ? normalized : null;
}

function normalizeOptionalDocumentValue(value: string | null | undefined) {
  const normalized = normalizeOptionalValue(value);
  return normalized && normalized !== "-" ? normalized : undefined;
}

function formatPdfQuantity(value: number | string) {
  const quantity = Math.max(toNumber(value), 0);

  if (Number.isInteger(quantity)) {
    return String(quantity);
  }

  return quantity.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3
  });
}

function buildQuoteProposalTitle(quote: QuoteRow, context: ResolvedQuoteContext) {
  const explicitTitle = normalizeOptionalValue(quote.title);
  if (explicitTitle) {
    return explicitTitle;
  }

  if (context.petName !== "-") {
    return `Proposta comercial para ${context.petName}`;
  }

  return `Proposta comercial para ${context.customerName}`;
}

function buildQuoteLeadText(quote: QuoteRow, context: ResolvedQuoteContext) {
  const parts = [
    `Documento preparado para ${context.customerName}.`,
    context.petName !== "-" ? `Pet de referência: ${context.petName}.` : null,
    quote.expires_at ? `Validade comercial até ${formatDate(quote.expires_at)}.` : null
  ].filter((value): value is string => Boolean(value));

  return parts.join(" ");
}

function buildCustomerAddress(clinic: ClinicQuoteSettings | null) {
  if (!clinic) return "-";
  const parts = [
    clinic.address_street,
    clinic.address_number,
    clinic.address_complement,
    clinic.address_district,
    clinic.address_city,
    clinic.address_state,
    clinic.address_zip
  ]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value));
  return parts.length > 0 ? parts.join(", ") : "-";
}

function buildShareMessage(quote: QuoteRow, clinic: ClinicQuoteSettings | null) {
  const context = resolveQuoteSnapshotContext(quote, clinic, clinic?.name ?? "Clínica");
  return buildQuoteShareMessage({
    clinicName: context.clinicName,
    clinicEmail: normalizeOptionalValue(context.clinicEmail),
    clinicPhone: normalizeOptionalValue(context.clinicPhone),
    clinicWhatsappPhone: normalizeOptionalValue(context.clinicWhatsappPhone),
    customerName: context.customerName,
    petName: context.petName,
    quoteLabel: quoteNumberLabel(quote),
    totalLabel: formatCurrency(toNumber(quote.total)),
    validityLabel: quote.expires_at ? formatDate(quote.expires_at) : "Sem validade definida",
    notes: quote.notes
  });
}

function parseQuoteContextSnapshot(value: unknown): QuoteContextSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as QuoteContextSnapshot;
}

function resolveQuoteSnapshotContext(
  quote: QuoteRow,
  clinic: ClinicQuoteSettings | null,
  clinicNameFallback: string
): ResolvedQuoteContext {
  const snapshot = quote.context_snapshot;
  const customer = firstRelationItem(quote.customers);
  const pet = firstRelationItem(quote.pets);
  const clinicSnapshot = snapshot?.clinic;
  const customerSnapshot = snapshot?.customer;
  const petSnapshot = snapshot?.pet;

  return {
    clinicName: normalizeDisplayValue(
      clinicSnapshot?.name,
      normalizeDisplayValue(clinic?.name, clinicNameFallback)
    ),
    clinicLegalName: normalizeDisplayValue(clinicSnapshot?.legalName, clinic?.legal_name ?? "-"),
    clinicTaxId: normalizeDisplayValue(clinicSnapshot?.taxId, clinic?.tax_id ?? "-"),
    clinicEmail: normalizeDisplayValue(clinicSnapshot?.email, clinic?.email ?? "-"),
    clinicPhone: normalizeDisplayValue(clinicSnapshot?.phone, clinic?.phone ?? "-"),
    clinicWhatsappPhone: normalizeDisplayValue(
      clinicSnapshot?.whatsappPhone,
      clinic?.whatsapp_phone ?? "-"
    ),
    clinicWebsite: normalizeDisplayValue(clinicSnapshot?.website, clinic?.website ?? "-"),
    clinicAddress: normalizeDisplayValue(clinicSnapshot?.address, buildCustomerAddress(clinic)),
    quoteTerms: normalizeDisplayValue(clinicSnapshot?.quoteTerms, clinic?.quote_terms ?? "-"),
    quoteFooter: normalizeOptionalValue(clinicSnapshot?.quoteFooter) ?? clinic?.quote_footer ?? "",
    customerName: normalizeDisplayValue(
      customerSnapshot?.fullName,
      customer?.full_name ?? "Não informado"
    ),
    customerDocument: normalizeDisplayValue(customerSnapshot?.document, "-"),
    customerEmail: normalizeDisplayValue(customerSnapshot?.email, customer?.email ?? "-"),
    customerPhone: normalizeDisplayValue(customerSnapshot?.phone, customer?.phone ?? "-"),
    petName: normalizeDisplayValue(petSnapshot?.name, pet?.name ?? "Sem pet"),
    petSpecies: normalizeDisplayValue(petSnapshot?.species, "-")
  };
}

export function OrcamentosPanel({
  clinicId,
  clinicName,
  currentUserId,
  currentUserEmail,
  currentUserName,
  currentUserRoleName,
  canWriteQuotes,
  canConvertQuotes,
  canUseLoyalty,
  initialQuoteId = null,
  initialPanelMode = null,
  initialTab = "consultar"
}: OrcamentosPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const canShareQuotes = canWriteQuotes || canConvertQuotes;

  const [quotes, setQuotes] = useState<QuoteRow[]>([]);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);
  const [initialQuoteApplied, setInitialQuoteApplied] = useState(false);
  const [quoteItems, setQuoteItems] = useState<QuoteItemRow[]>([]);
  const [shareHistory, setShareHistory] = useState<QuoteShareRow[]>([]);
  const [loyaltyAccount, setLoyaltyAccount] = useState<LoyaltyAccountRow | null>(null);
  const [loyaltyRedemptions, setLoyaltyRedemptions] = useState<LoyaltyRedemptionRow[]>([]);
  const [quoteCustomerLoyaltyRuleId, setQuoteCustomerLoyaltyRuleId] = useState<string | null>(null);
  const [quoteLoyaltyRules, setQuoteLoyaltyRules] = useState<LoyaltyRuleRow[]>([]);
  const [clinicSettings, setClinicSettings] = useState<ClinicQuoteSettings | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [submittingQuote, setSubmittingQuote] = useState(false);
  const [submittingItem, setSubmittingItem] = useState(false);
  const [savingQuoteDetails, setSavingQuoteDetails] = useState(false);
  const [processingQuoteId, setProcessingQuoteId] = useState<string | null>(null);
  const [sharingQuoteId, setSharingQuoteId] = useState<string | null>(null);
  const [deletingQuoteId, setDeletingQuoteId] = useState<string | null>(null);
  const [quotePendingDeletion, setQuotePendingDeletion] = useState<QuoteRow | null>(null);
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);
  const [redeemingLoyalty, setRedeemingLoyalty] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [activeTab, setActiveTab] = useState<QuotesViewTab>(initialTab);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const isMobile = useViewportMatch(760);
  const [includePdfOnWhatsapp, setIncludePdfOnWhatsapp] = useState(false);

  const [quoteTitle, setQuoteTitle] = useState("");
  const [quoteCustomerId, setQuoteCustomerId] = useState("");
  const [quoteCustomerLabel, setQuoteCustomerLabel] = useState("");
  const [quotePetId, setQuotePetId] = useState("");
  const [quotePetLabel, setQuotePetLabel] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");
  const [quoteExpiresAt, setQuoteExpiresAt] = useState("");
  const [quoteAdditionalDiscount, setQuoteAdditionalDiscount] = useState("0");
  const [redeemPoints, setRedeemPoints] = useState("");

  const [detailTitle, setDetailTitle] = useState("");
  const [detailNotes, setDetailNotes] = useState("");
  const [detailExpiresAt, setDetailExpiresAt] = useState("");
  const [detailAdditionalDiscount, setDetailAdditionalDiscount] = useState("0");
  const [quotePanelMode, setQuotePanelMode] = useState<"view" | "edit" | null>(null);

  const [itemType, setItemType] = useState<QuoteItemType>("service");
  const [itemReferenceId, setItemReferenceId] = useState("");
  const [itemReferenceLabel, setItemReferenceLabel] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemQuantity, setItemQuantity] = useState("1");
  const [itemUnitPrice, setItemUnitPrice] = useState("0");
  const [itemDiscount, setItemDiscount] = useState("0");
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  useEffect(() => {
    if (!isMobile) {
      setFiltersOpen(false);
    }
  }, [isMobile]);

  const viewTabOptions = useMemo(
    () =>
      canWriteQuotes
        ? [
            { value: "consultar", label: "Consultar orçamentos" },
            { value: "criar", label: "Criar orçamento" }
          ]
        : [{ value: "consultar", label: "Consultar orçamentos" }],
    [canWriteQuotes]
  );

  const selectedQuote = useMemo(
    () => quotes.find((quote) => quote.id === selectedQuoteId) ?? null,
    [quotes, selectedQuoteId]
  );
  const selectedQuoteContext = useMemo(
    () =>
      selectedQuote ? resolveQuoteSnapshotContext(selectedQuote, clinicSettings, clinicName) : null,
    [clinicName, clinicSettings, selectedQuote]
  );
  const effectiveLoyaltyRule = useMemo(
    () => resolveEffectiveLoyaltyRule(quoteCustomerLoyaltyRuleId, quoteLoyaltyRules),
    [quoteCustomerLoyaltyRuleId, quoteLoyaltyRules]
  );
  const effectiveLoyaltyRuleSource = useMemo(
    () => loyaltyRuleAssignmentSource(quoteCustomerLoyaltyRuleId, quoteLoyaltyRules),
    [quoteCustomerLoyaltyRuleId, quoteLoyaltyRules]
  );

  const canManageDraftSelectedQuote = Boolean(
    selectedQuote && canWriteQuotes && selectedQuote.status === "draft"
  );
  const canDeleteSelectedQuote = Boolean(
    selectedQuote && canWriteQuotes && canDeleteQuote(selectedQuote.status)
  );
  const isEditingSelectedQuote = Boolean(quotePanelMode === "edit" && canManageDraftSelectedQuote);
  const activeItemTypeConfig = useMemo(() => itemTypeConfig(itemType), [itemType]);
  const itemPreview = useMemo(() => {
    const quantity = Math.max(toNumber(itemQuantity), 0);
    const unitPrice = Math.max(toNumber(itemUnitPrice), 0);
    const discount = Math.max(toNumber(itemDiscount), 0);
    const total = Math.max(quantity * unitPrice - discount, 0);
    return {
      quantity,
      unitPrice,
      discount,
      total
    };
  }, [itemDiscount, itemQuantity, itemUnitPrice]);

  const handleChangeItemType = useCallback((nextType: QuoteItemType) => {
    setItemType(nextType);
    setItemReferenceId("");
    setItemReferenceLabel("");
    setItemDescription("");
    if (nextType === "package" || nextType === "vaccine") {
      setItemQuantity("1");
    }
  }, []);

  const resetItemForm = useCallback(() => {
    setEditingItemId(null);
    setItemType("service");
    setItemReferenceId("");
    setItemReferenceLabel("");
    setItemDescription("");
    setItemQuantity("1");
    setItemUnitPrice("0");
    setItemDiscount("0");
  }, []);

  const fetchQuoteItems = useCallback(
    async (quoteId: string) => {
      if (!supabase) {
        return {
          items: [] as QuoteItemRow[],
          error: "Supabase não configurado."
        };
      }

      const { data: itemsData, error: itemsError } = await supabase
        .from("quote_items")
        .select("*")
        .eq("clinic_id", clinicId)
        .eq("quote_id", quoteId)
        .order("created_at", { ascending: true });

      if (itemsError || !itemsData) {
        return {
          items: [] as QuoteItemRow[],
          error: "Não foi possível carregar itens do orçamento selecionado."
        };
      }

      const baseItems = (itemsData ?? []) as QuoteItemBaseRow[];
      const catalogIds = uniqueIds(baseItems.map((item) => item.catalog_item_id));
      const packageIds = uniqueIds(baseItems.map((item) => item.package_id));
      const vaccinationIds = uniqueIds(baseItems.map((item) => item.vaccination_id));
      const emptyResult = { data: [], error: null } as const;

      const [catalogResult, packagesResult, vaccinationsResult] = await Promise.all([
        catalogIds.length > 0
          ? supabase
              .from("catalog_items")
              .select("id, name, kind, grooming_service_kind, sku")
              .eq("clinic_id", clinicId)
              .in("id", catalogIds)
          : Promise.resolve(emptyResult),
        packageIds.length > 0
          ? supabase
              .from("packages")
              .select("id, name, code")
              .eq("clinic_id", clinicId)
              .in("id", packageIds)
          : Promise.resolve(emptyResult),
        vaccinationIds.length > 0
          ? supabase
              .from("vaccinations")
              .select("id, vaccine_name, dose")
              .eq("clinic_id", clinicId)
              .in("id", vaccinationIds)
          : Promise.resolve(emptyResult)
      ]);

      const catalogRows = (catalogResult.data ?? []) as CatalogLookupRow[];
      const packageRows = (packagesResult.data ?? []) as PackageLookupRow[];
      const vaccinationRows = (vaccinationsResult.data ?? []) as VaccinationLookupRow[];

      const catalogMap = new Map<string, CatalogRelation>(
        catalogRows.map((row) => [
          row.id,
          {
            name: row.name,
            kind: row.kind,
            grooming_service_kind: row.grooming_service_kind,
            sku: row.sku
          }
        ])
      );
      const packageMap = new Map<string, PackageRelation>(
        packageRows.map((row) => [
          row.id,
          {
            name: row.name,
            code: row.code
          }
        ])
      );
      const vaccinationMap = new Map<string, VaccinationRelation>(
        vaccinationRows.map((row) => [
          row.id,
          {
            vaccine_name: row.vaccine_name,
            dose: row.dose
          }
        ])
      );

      const items = baseItems.map((item) => {
        const quantity = toNumber(item.quantity);
        const unitPrice = toNumber(item.unit_price);
        const itemDiscount = toNumber(item.item_discount);
        const lineTotal = item.line_total ?? Math.max(quantity * unitPrice - itemDiscount, 0);
        const parsedType = parseQuoteItemType(item.item_type);
        const catalogItemId = item.catalog_item_id ?? null;
        const packageId = item.package_id ?? null;
        const vaccinationId = item.vaccination_id ?? null;
        const catalog = catalogItemId ? (catalogMap.get(catalogItemId) ?? null) : null;
        const packageRelation = packageId ? (packageMap.get(packageId) ?? null) : null;
        const vaccination = vaccinationId ? (vaccinationMap.get(vaccinationId) ?? null) : null;

        return {
          id: item.id,
          item_type: parsedType,
          description: item.description ?? "",
          quantity,
          unit_price: unitPrice,
          item_discount: itemDiscount,
          line_total: lineTotal,
          catalog_item_id: catalogItemId,
          package_id: packageId,
          vaccination_id: vaccinationId,
          catalog_items: catalog,
          packages: packageRelation,
          vaccinations: vaccination
        } satisfies QuoteItemRow;
      });

      return {
        items,
        error: null
      };
    },
    [clinicId, supabase]
  );

  const loadQuotes = useCallback(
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

      const [quotesResult, clinicResult] = await Promise.all([
        supabase
          .from("quotes")
          .select("*")
          .eq("clinic_id", clinicId)
          .order("created_at", { ascending: false })
          .limit(800),
        supabase.from("clinics").select("*").eq("id", clinicId).maybeSingle()
      ]);

      if (quotesResult.error) {
        const detail = quotesResult.error.message ? ` (${quotesResult.error.message})` : "";
        setErrorMessage(`Não foi possível carregar os orçamentos.${detail}`);
        setQuotes([]);
      } else {
        const quoteRows = (quotesResult.data ?? []) as QuoteBaseRow[];
        const customerIds = uniqueIds(quoteRows.map((quote) => quote.customer_id));
        const petIds = uniqueIds(quoteRows.map((quote) => quote.pet_id));
        const emptyResult = { data: [], error: null } as const;

        const [customersResult, petsResult] = await Promise.all([
          customerIds.length > 0
            ? supabase
                .from("customers")
                .select("id, full_name, email, phone")
                .eq("clinic_id", clinicId)
                .in("id", customerIds)
            : Promise.resolve(emptyResult),
          petIds.length > 0
            ? supabase.from("pets").select("id, name").eq("clinic_id", clinicId).in("id", petIds)
            : Promise.resolve(emptyResult)
        ]);

        const customerRows = (customersResult.data ?? []) as Array<{
          id: string;
          full_name: string | null;
          email: string | null;
          phone: string | null;
        }>;
        const petRows = (petsResult.data ?? []) as Array<{
          id: string;
          name: string | null;
        }>;

        const customerMap = new Map<string, CustomerRelation>(
          customerRows.map((row) => [
            row.id,
            {
              full_name: row.full_name,
              email: row.email,
              phone: row.phone
            }
          ])
        );
        const petMap = new Map<string, PetRelation>(
          petRows.map((row) => [
            row.id,
            {
              name: row.name
            }
          ])
        );

        const loadedQuotes = quoteRows.map((quote) => ({
          id: quote.id,
          quote_number: quote.quote_number ?? null,
          title: quote.title ?? null,
          customer_id: quote.customer_id,
          pet_id: quote.pet_id ?? null,
          status: parseQuoteStatus(quote.status),
          subtotal: quote.subtotal ?? 0,
          discount_total: quote.discount_total ?? 0,
          loyalty_discount: quote.loyalty_discount ?? 0,
          total: quote.total ?? 0,
          notes: quote.notes ?? null,
          expires_at: quote.expires_at ?? null,
          sent_at: quote.sent_at ?? null,
          approved_at: quote.approved_at ?? null,
          rejected_at: quote.rejected_at ?? null,
          rejection_reason: quote.rejection_reason ?? null,
          converted_at: quote.converted_at ?? null,
          context_snapshot: parseQuoteContextSnapshot(quote.context_snapshot),
          created_at: quote.created_at,
          updated_at: quote.updated_at,
          customers: customerMap.get(quote.customer_id) ?? null,
          pets: quote.pet_id ? (petMap.get(quote.pet_id) ?? null) : null
        }));

        setQuotes(loadedQuotes);
        setSelectedQuoteId((current) => {
          if (!current) return null;
          const exists = loadedQuotes.some((quote) => quote.id === current);
          return exists ? current : null;
        });
      }

      if (!clinicResult.error && clinicResult.data) {
        setClinicSettings(clinicResult.data as ClinicQuoteSettings);
      }

      setLoading(false);
      setRefreshing(false);
    },
    [clinicId, supabase]
  );

  const loadSelectedQuoteDetails = useCallback(async () => {
    if (!supabase || !selectedQuoteId) {
      setQuoteItems([]);
      setShareHistory([]);
      setLoyaltyAccount(null);
      setLoyaltyRedemptions([]);
      setQuoteCustomerLoyaltyRuleId(null);
      setQuoteLoyaltyRules([]);
      return;
    }

    setLoadingDetails(true);

    const quote = quotes.find((item) => item.id === selectedQuoteId) ?? null;
    const [itemsResult, sharesResult] = await Promise.all([
      fetchQuoteItems(selectedQuoteId),
      supabase
        .from("quote_shares")
        .select("id, channel, recipient, delivery_status, message, sent_at")
        .eq("clinic_id", clinicId)
        .eq("quote_id", selectedQuoteId)
        .order("sent_at", { ascending: false })
    ]);

    if (itemsResult.error) {
      setErrorMessage(itemsResult.error);
      setQuoteItems(itemsResult.items);
    } else {
      setQuoteItems(itemsResult.items);
    }

    if (sharesResult.error) {
      setShareHistory([]);
    } else {
      setShareHistory((sharesResult.data ?? []) as QuoteShareRow[]);
    }

    if (canUseLoyalty && quote?.customer_id) {
      const [accountResult, redemptionsResult, customerResult, rulesResult] = await Promise.all([
        supabase
          .from("loyalty_accounts")
          .select("id, points_balance, lifetime_earned, lifetime_redeemed")
          .eq("clinic_id", clinicId)
          .eq("customer_id", quote.customer_id)
          .maybeSingle(),
        supabase
          .from("loyalty_redemptions")
          .select("id, points_spent, monetary_discount, status, created_at")
          .eq("clinic_id", clinicId)
          .eq("quote_id", selectedQuoteId)
          .order("created_at", { ascending: false }),
        supabase
          .from("customers")
          .select("loyalty_rule_id")
          .eq("clinic_id", clinicId)
          .eq("id", quote.customer_id)
          .maybeSingle(),
        supabase
          .from("loyalty_rules")
          .select(
            "id, name, is_active, is_default, points_factor, redeem_percent_cap, redeem_value_per_point"
          )
          .eq("clinic_id", clinicId)
          .order("is_default", { ascending: false })
          .order("name", { ascending: true })
      ]);

      setLoyaltyAccount((accountResult.data ?? null) as LoyaltyAccountRow | null);
      setLoyaltyRedemptions((redemptionsResult.data ?? []) as LoyaltyRedemptionRow[]);
      setQuoteCustomerLoyaltyRuleId(
        ((customerResult.data ?? null) as { loyalty_rule_id?: string | null } | null)?.loyalty_rule_id ??
          null
      );
      setQuoteLoyaltyRules((rulesResult.data ?? []) as LoyaltyRuleRow[]);
    } else {
      setLoyaltyAccount(null);
      setLoyaltyRedemptions([]);
      setQuoteCustomerLoyaltyRuleId(null);
      setQuoteLoyaltyRules([]);
    }

    setLoadingDetails(false);
  }, [canUseLoyalty, clinicId, fetchQuoteItems, quotes, selectedQuoteId, supabase]);

  useEffect(() => {
    void loadQuotes(false);
  }, [loadQuotes]);

  useEffect(() => {
    void loadSelectedQuoteDetails();
  }, [loadSelectedQuoteDetails]);

  useEffect(() => {
    if (!selectedQuote) {
      setDetailTitle("");
      setDetailNotes("");
      setDetailExpiresAt("");
      setDetailAdditionalDiscount("0");
      resetItemForm();
      return;
    }

    setRedeemPoints("");
    setDetailTitle(selectedQuote.title ?? "");
    setDetailNotes(selectedQuote.notes ?? "");
    setDetailExpiresAt(selectedQuote.expires_at ?? "");
    setDetailAdditionalDiscount(toNumber(selectedQuote.loyalty_discount).toFixed(2));
    resetItemForm();
  }, [resetItemForm, selectedQuote]);

  useEffect(() => {
    if (!quoteExpiresAt) {
      setQuoteExpiresAt(buildDefaultExpiryDate(clinicSettings?.default_quote_validity_days ?? 7));
    }
  }, [clinicSettings, quoteExpiresAt]);

  useEffect(() => {
    if (!canWriteQuotes && activeTab === "criar") {
      setActiveTab("consultar");
    }
  }, [activeTab, canWriteQuotes]);

  useEffect(() => {
    if (!selectedQuote) {
      setQuotePanelMode(null);
    }
  }, [selectedQuote]);

  useEffect(() => {
    if (quotePanelMode === "edit" && selectedQuote && !canManageDraftSelectedQuote) {
      setQuotePanelMode("view");
    }
  }, [canManageDraftSelectedQuote, quotePanelMode, selectedQuote]);

  useEffect(() => {
    if (initialQuoteApplied || !initialQuoteId) {
      return;
    }

    const initialQuote = quotes.find((quote) => quote.id === initialQuoteId);
    if (!initialQuote) {
      return;
    }

    setSelectedQuoteId(initialQuote.id);
    setActiveTab("consultar");
    setQuotePanelMode(
      initialPanelMode === "edit" && canWriteQuotes && initialQuote.status === "draft"
        ? "edit"
        : "view"
    );
    setInitialQuoteApplied(true);

    if (typeof window !== "undefined") {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete("quoteId");
      nextUrl.searchParams.delete("mode");
      window.history.replaceState({}, "", nextUrl.toString());
    }
  }, [canWriteQuotes, initialPanelMode, initialQuoteApplied, initialQuoteId, quotes]);

  const filteredQuotes = useMemo(() => {
    const normalizedTerm = searchTerm.trim().toLowerCase();
    return quotes.filter((quote) => {
      if (statusFilter !== "all" && quote.status !== statusFilter) return false;
      if (!normalizedTerm) return true;

      const context = resolveQuoteSnapshotContext(quote, clinicSettings, clinicName);
      const number = quoteNumberLabel(quote);
      const haystack = [
        quote.title ?? "",
        context.customerName,
        context.customerDocument,
        context.petName,
        number,
        statusLabel(quote.status)
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedTerm);
    });
  }, [clinicName, clinicSettings, quotes, searchTerm, statusFilter]);

  const kpis = useMemo(() => {
    const totalValue = filteredQuotes.reduce((sum, quote) => sum + toNumber(quote.total), 0);
    const draftCount = filteredQuotes.filter((quote) => quote.status === "draft").length;
    const officialCount = filteredQuotes.filter(
      (quote) => quote.status === "sent" || quote.status === "approved"
    ).length;
    const convertedValue = filteredQuotes
      .filter((quote) => quote.status === "converted")
      .reduce((sum, quote) => sum + toNumber(quote.total), 0);
    return {
      totalValue,
      draftCount,
      officialCount,
      convertedValue
    };
  }, [filteredQuotes]);

  const searchCustomer = useCallback(
    async (term: string) => {
      if (!supabase) return [];
      return searchCustomerOptions(supabase, clinicId, term);
    },
    [clinicId, supabase]
  );

  const searchPet = useCallback(
    async (term: string) => {
      if (!supabase) return [];
      return searchPetOptions(supabase, clinicId, term, {
        customerId: quoteCustomerId || undefined
      });
    },
    [clinicId, quoteCustomerId, supabase]
  );

  const searchItemReference = useCallback(
    async (term: string) => {
      if (!supabase || !selectedQuote) return [];
      if (isCatalogBackedQuoteItemType(itemType)) {
        return searchCatalogItemOptions(supabase, clinicId, term, {
          kind: itemType as CatalogKind
        });
      }
      if (itemType === "package") {
        return searchPackageOptions(supabase, clinicId, term);
      }
      if (itemType === "vaccine") {
        return searchVaccinationOptions(supabase, clinicId, term, {
          customerId: selectedQuote.customer_id,
          petId: selectedQuote.pet_id
        });
      }
      return [];
    },
    [clinicId, itemType, selectedQuote, supabase]
  );

  function openQuotePanel(quote: QuoteRow, mode: "view" | "edit") {
    setSelectedQuoteId(quote.id);
    if (mode === "edit" && canWriteQuotes && quote.status === "draft") {
      setQuotePanelMode("edit");
      return;
    }
    setQuotePanelMode("view");
    if (mode === "edit" && quote.status !== "draft") {
      setFeedbackMessage("Somente orçamentos em rascunho podem ser editados.");
    }
  }

  function closeQuotePanel() {
    setQuotePanelMode(null);
    setSelectedQuoteId(null);
  }

  async function fetchQuoteItemsForPdf(quoteId: string) {
    const result = await fetchQuoteItems(quoteId);
    if (result.error) {
      setErrorMessage(result.error);
      return null;
    }
    return result.items;
  }

  function buildQuotePdfPayload(
    quote: QuoteRow,
    items: QuoteItemRow[],
    layout: QuotePdfLayout = "complete"
  ) {
    const context = resolveQuoteSnapshotContext(quote, clinicSettings, clinicName);
    const responsibleName = normalizeOptionalValue(currentUserName) ?? currentUserEmail;
    const responsibleRole =
      normalizeOptionalValue(currentUserRoleName) ?? "Responsável pela emissão";
    const exportDate = new Date();
    const generatedAt = formatDateTime(exportDate.toISOString());
    const customerFileLabel = sanitizeFilenamePart(context.customerName, "cliente");
    const exportDateFileLabel = buildExportDateFilenamePart(exportDate);
    const customerSignatureDetail =
      normalizeOptionalDocumentValue(context.customerDocument) ??
      normalizeOptionalDocumentValue(context.customerPhone) ??
      normalizeOptionalDocumentValue(context.customerEmail);

    return {
      filename: `orcamento-${quoteNumberLabel(quote).replace("#", "")}-${customerFileLabel}-${exportDateFileLabel}${layout === "simple" ? "-simplificado" : ""}.pdf`,
      quoteLabel: quoteNumberLabel(quote),
      clinicName: context.clinicName,
      statusLabel: statusLabel(quote.status),
      layout,
      proposalTitle: buildQuoteProposalTitle(quote, context),
      leadText: buildQuoteLeadText(quote, context),
      meta: [
        { label: "Situação", value: statusLabel(quote.status) },
        { label: "Emissão", value: formatDateTime(quote.created_at) },
        { label: "Validade", value: formatDate(quote.expires_at) },
        { label: "PDF gerado em", value: generatedAt },
        { label: "Gerado por", value: responsibleName }
      ],
      clinicSection: {
        title: "Clínica emissora",
        lines: [
          context.clinicName,
          context.clinicLegalName,
          `Doc.: ${context.clinicTaxId}`,
          `Telefone: ${context.clinicPhone}`,
          `WhatsApp: ${context.clinicWhatsappPhone}`,
          `E-mail: ${context.clinicEmail}`,
          `Endereço: ${context.clinicAddress}`,
          `Site: ${context.clinicWebsite}`
        ]
      },
      customerSection: {
        title: "Cliente e atendimento",
        lines: [
          context.customerName,
          `Pet: ${context.petName}`,
          `Espécie: ${context.petSpecies}`,
          `Documento: ${context.customerDocument}`,
          `Telefone: ${context.customerPhone}`,
          `E-mail: ${context.customerEmail}`,
          `Validade: ${formatDate(quote.expires_at)}`,
          `Emissão: ${formatDateTime(quote.created_at)}`
        ]
      },
      items: items.map((item) => ({
        description: resolveQuoteItemName(item),
        type: itemTypeLabel(item.item_type),
        quantity: formatPdfQuantity(item.quantity),
        unitPrice: formatCurrency(toNumber(item.unit_price)),
        discount: formatCurrency(toNumber(item.item_discount)),
        total: formatCurrency(toNumber(item.line_total))
      })),
      totals: [
        { label: "Subtotal", value: formatCurrency(toNumber(quote.subtotal)) },
        { label: "Desconto comercial", value: formatCurrency(toNumber(quote.discount_total)) },
        {
          label: "Desconto adicional/fidelidade",
          value: formatCurrency(toNumber(quote.loyalty_discount))
        },
        { label: "Total", value: formatCurrency(toNumber(quote.total)), emphasize: true }
      ],
      signatures: [
        {
          label: "Responsável da clínica",
          name: responsibleName,
          detail: `${responsibleRole} - ${currentUserEmail}`
        },
        {
          label: "Cliente / responsável",
          name: context.customerName,
          detail: customerSignatureDetail ? `Documento ou contato: ${customerSignatureDetail}` : undefined
        }
      ],
      acceptanceNote:
        "Ao assinar este orçamento, as partes confirmam os itens, valores, condições comerciais e a responsabilidade pelo atendimento descrito neste documento.",
      terms: normalizeOptionalDocumentValue(context.quoteTerms),
      notes: normalizeOptionalDocumentValue(quote.notes),
      footer: normalizeOptionalDocumentValue(context.quoteFooter),
      isDraft: quote.status === "draft"
    };
  }

  function downloadFile(file: File) {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function handleCreateQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);

    if (!canWriteQuotes) {
      setErrorMessage("Seu perfil não possui permissão quotes.write.");
      return;
    }

    if (!supabase) {
      setErrorMessage(
        "Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    if (!quoteCustomerId) {
      setErrorMessage("Selecione um cliente para criar o orçamento.");
      return;
    }

    const additionalDiscount = parseNonNegativeAmount(quoteAdditionalDiscount);
    if (additionalDiscount === null) {
      setErrorMessage("Desconto adicional inválido.");
      return;
    }

    setSubmittingQuote(true);

    const { data, error } = await supabase
      .from("quotes")
      .insert({
        clinic_id: clinicId,
        customer_id: quoteCustomerId,
        pet_id: quotePetId || null,
        status: "draft",
        title: toNullableString(quoteTitle),
        notes: toNullableString(quoteNotes),
        loyalty_discount: additionalDiscount,
        expires_at: quoteExpiresAt || null,
        created_by: currentUserId
      })
      .select("id")
      .single();

    setSubmittingQuote(false);

    if (error || !data?.id) {
      const detail = error?.message ? ` (${error.message})` : "";
      setErrorMessage(`Não foi possível criar o orçamento.${detail}`);
      return;
    }

    setQuoteTitle("");
    setQuoteCustomerId("");
    setQuoteCustomerLabel("");
    setQuotePetId("");
    setQuotePetLabel("");
    setQuoteNotes("");
    setQuoteAdditionalDiscount("0");
    setQuoteExpiresAt(buildDefaultExpiryDate(clinicSettings?.default_quote_validity_days ?? 7));
    setFeedbackMessage("Rascunho de orçamento criado com sucesso.");
    await loadQuotes(true);
    setSelectedQuoteId(data.id);
    setQuotePanelMode("edit");
    setActiveTab("consultar");
  }

  async function updateQuoteStatus(quote: QuoteRow, nextStatus: QuoteStatus) {
    if (!supabase) return;
    if (nextStatus === "converted" && !canConvertQuotes) {
      setErrorMessage("Seu perfil não possui permissão quotes.convert.");
      return;
    }

    if (nextStatus !== "converted" && !canWriteQuotes) {
      setErrorMessage("Seu perfil não possui permissão quotes.write.");
      return;
    }

    const payload: {
      status: QuoteStatus;
      rejection_reason?: string | null;
    } = {
      status: nextStatus
    };

    if (nextStatus === "rejected") {
      const reason = window.prompt("Informe o motivo da rejeição (mín. 3 caracteres):", "");
      if (!reason || reason.trim().length < 3) {
        setErrorMessage("Rejeição cancelada. Informe um motivo válido.");
        return;
      }
      payload.rejection_reason = reason.trim();
    } else {
      payload.rejection_reason = null;
    }

    setProcessingQuoteId(quote.id);
    setErrorMessage(null);
    setFeedbackMessage(null);

    const { error } = await supabase
      .from("quotes")
      .update(payload)
      .eq("clinic_id", clinicId)
      .eq("id", quote.id);

    setProcessingQuoteId(null);

    if (error) {
      setErrorMessage("Não foi possível atualizar o status do orçamento.");
      return;
    }

    setFeedbackMessage(`Orçamento ${quoteNumberLabel(quote)} atualizado para ${statusLabel(nextStatus)}.`);
    await loadQuotes(true);
    await loadSelectedQuoteDetails();
  }

  function handleAskDeleteQuote(quote: QuoteRow) {
    if (!canWriteQuotes) {
      setErrorMessage("Seu perfil não possui permissão quotes.write.");
      return;
    }

    if (!canDeleteQuote(quote.status)) {
      setErrorMessage(
        "Somente orçamentos em rascunho, enviados ou rejeitados podem ser excluídos."
      );
      return;
    }

    setErrorMessage(null);
    setFeedbackMessage(null);
    setQuotePendingDeletion(quote);
  }

  async function handleConfirmDeleteQuote() {
    if (!supabase || !quotePendingDeletion) return;

    const quote = quotePendingDeletion;

    setDeletingQuoteId(quote.id);
    setErrorMessage(null);
    setFeedbackMessage(null);

    const { error } = await supabase
      .from("quotes")
      .delete()
      .eq("clinic_id", clinicId)
      .eq("id", quote.id);

    setDeletingQuoteId(null);

    if (error) {
      const detail = error.message ? ` (${error.message})` : "";
      setErrorMessage(`Não foi possível excluir o orçamento.${detail}`);
      return;
    }

    setQuotePendingDeletion(null);

    if (selectedQuoteId === quote.id) {
      closeQuotePanel();
    }

    setFeedbackMessage(`Orçamento ${quoteNumberLabel(quote)} excluído com sucesso.`);
    await loadQuotes(true);
  }

  async function handleSaveQuoteDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);

    if (!selectedQuote || !canManageDraftSelectedQuote || !supabase) {
      return;
    }

    const additionalDiscount = parseNonNegativeAmount(detailAdditionalDiscount);
    if (additionalDiscount === null) {
      setErrorMessage("Desconto adicional inválido.");
      return;
    }

    const subtotal = toNumber(selectedQuote.subtotal);
    const itemDiscounts = toNumber(selectedQuote.discount_total);
    const total = Math.max(subtotal - itemDiscounts - additionalDiscount, 0);

    setSavingQuoteDetails(true);

    const { error } = await supabase
      .from("quotes")
      .update({
        title: toNullableString(detailTitle),
        notes: toNullableString(detailNotes),
        expires_at: detailExpiresAt || null,
        loyalty_discount: additionalDiscount,
        total
      })
      .eq("clinic_id", clinicId)
      .eq("id", selectedQuote.id);

    setSavingQuoteDetails(false);

    if (error) {
      setErrorMessage("Não foi possível salvar os dados do orçamento.");
      return;
    }

    setFeedbackMessage("Dados do orçamento salvos com sucesso.");
    await loadQuotes(true);
  }

  useEffect(() => {
    async function hydrateItemDefaults() {
      if (!supabase || !itemReferenceId) return;
      if (itemType === "reward") return;

      if (isCatalogBackedQuoteItemType(itemType)) {
        const { data } = await supabase
          .from("catalog_items")
          .select("name, sale_price")
          .eq("clinic_id", clinicId)
          .eq("id", itemReferenceId)
          .maybeSingle();
        if (data) {
          if (!itemDescription.trim()) setItemDescription(data.name ?? "");
          const price = toNumber((data as { sale_price: number | string | null }).sale_price);
          setItemUnitPrice(price.toFixed(2));
        }
        return;
      }

      if (itemType === "package") {
        const { data } = await supabase
          .from("packages")
          .select("name, total_price")
          .eq("clinic_id", clinicId)
          .eq("id", itemReferenceId)
          .maybeSingle();
        if (data) {
          if (!itemDescription.trim()) setItemDescription(data.name ?? "");
          const price = toNumber((data as { total_price: number | string | null }).total_price);
          setItemUnitPrice(price.toFixed(2));
        }
        return;
      }

      if (itemType === "vaccine") {
        const { data } = await supabase
          .from("vaccinations")
          .select("vaccine_name, dose")
          .eq("clinic_id", clinicId)
          .eq("id", itemReferenceId)
          .maybeSingle();
        if (data) {
          if (!itemDescription.trim()) {
            const dose = (data as { dose: string | null }).dose;
            const suffix = dose ? ` - ${dose}` : "";
            setItemDescription(`Vacina: ${(data as { vaccine_name: string }).vaccine_name}${suffix}`);
          }
        }
      }
    }

    void hydrateItemDefaults();
  }, [clinicId, itemDescription, itemReferenceId, itemType, supabase]);

  function handleStartEditQuoteItem(item: QuoteItemRow) {
    if (!canManageDraftSelectedQuote) return;

    setEditingItemId(item.id);
    setItemType(item.item_type);
    setItemDescription(item.description ?? "");
    setItemQuantity(toNumber(item.quantity).toString());
    setItemUnitPrice(toNumber(item.unit_price).toFixed(2));
    setItemDiscount(toNumber(item.item_discount).toFixed(2));

    if (isCatalogBackedQuoteItemType(item.item_type)) {
      setItemReferenceId(item.catalog_item_id ?? "");
      const catalogItem = firstRelationItem(item.catalog_items);
      setItemReferenceLabel(
        catalogItem
          ? catalogItem.name
          : ""
      );
      return;
    }

    if (item.item_type === "package") {
      setItemReferenceId(item.package_id ?? "");
      setItemReferenceLabel(firstRelationItem(item.packages)?.name ?? "");
      return;
    }

    if (item.item_type === "vaccine") {
      const vaccine = firstRelationItem(item.vaccinations);
      const dose = vaccine?.dose ? ` - ${vaccine.dose}` : "";
      setItemReferenceId(item.vaccination_id ?? "");
      setItemReferenceLabel(vaccine ? `${vaccine.vaccine_name}${dose}` : "");
      return;
    }

    setItemReferenceId("");
    setItemReferenceLabel("");
  }

  async function handleAddQuoteItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);

    if (!selectedQuote || !supabase) {
      setErrorMessage("Selecione um orçamento antes de adicionar itens.");
      return;
    }

    if (!canWriteQuotes || selectedQuote.status !== "draft") {
      setErrorMessage("Somente orçamentos em rascunho podem receber novos itens.");
      return;
    }

    const quantity = Number(itemQuantity);
    const unitPrice = Number(itemUnitPrice);
    const discount = Number(itemDiscount);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setErrorMessage("Quantidade precisa ser maior que zero.");
      return;
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      setErrorMessage("Preço unitário inválido.");
      return;
    }
    if (!Number.isFinite(discount) || discount < 0) {
      setErrorMessage("Desconto inválido.");
      return;
    }

    if (itemType !== "reward" && !itemReferenceId) {
      setErrorMessage("Selecione o registro vinculado para o item.");
      return;
    }

    if (itemType === "reward" && !itemDescription.trim()) {
      setErrorMessage("Informe a descrição para o item de fidelidade.");
      return;
    }

    const payload: {
      item_type: QuoteItemType;
      description: string;
      quantity: number;
      unit_price: number;
      item_discount: number;
      catalog_item_id: string | null;
      package_id: string | null;
      vaccination_id: string | null;
    } = {
      item_type: itemType,
      description: itemDescription.trim(),
      quantity,
      unit_price: unitPrice,
      item_discount: discount,
      catalog_item_id: null,
      package_id: null,
      vaccination_id: null
    };

    if (isCatalogBackedQuoteItemType(itemType)) {
      payload.catalog_item_id = itemReferenceId;
    } else if (itemType === "package") {
      payload.package_id = itemReferenceId;
    } else if (itemType === "vaccine") {
      payload.vaccination_id = itemReferenceId;
    }

    setSubmittingItem(true);

    let error: { message?: string } | null = null;

    if (editingItemId) {
      const result = await supabase
        .from("quote_items")
        .update(payload)
        .eq("clinic_id", clinicId)
        .eq("id", editingItemId);
      error = result.error;
    } else {
      const result = await supabase.from("quote_items").insert({
        clinic_id: clinicId,
        quote_id: selectedQuote.id,
        created_by: currentUserId,
        ...payload
      });
      error = result.error;
    }

    setSubmittingItem(false);

    if (error) {
      setErrorMessage(
        editingItemId
          ? "Não foi possível salvar as alterações do item."
          : "Não foi possível adicionar o item ao orçamento."
      );
      return;
    }

    resetItemForm();
    setFeedbackMessage(
      editingItemId ? "Item atualizado no orçamento." : "Item adicionado ao orçamento."
    );
    await loadQuotes(true);
    await loadSelectedQuoteDetails();
  }

  async function handleDeleteQuoteItem(itemId: string) {
    if (!selectedQuote || !supabase || !canManageDraftSelectedQuote) return;

    setDeletingItemId(itemId);
    setErrorMessage(null);
    setFeedbackMessage(null);

    const { error } = await supabase
      .from("quote_items")
      .delete()
      .eq("clinic_id", clinicId)
      .eq("id", itemId);

    setDeletingItemId(null);

    if (error) {
      setErrorMessage("Não foi possível remover o item.");
      return;
    }

    setFeedbackMessage("Item removido do orçamento.");
    await loadQuotes(true);
    await loadSelectedQuoteDetails();
  }

  async function handleRedeemLoyalty(quote: QuoteRow) {
    if (!supabase || !canUseLoyalty) {
      setErrorMessage("Seu perfil não possui permissão loyalty.use.");
      return;
    }

    const parsedPoints = Number(redeemPoints);
    if (!Number.isFinite(parsedPoints) || parsedPoints <= 0) {
      setErrorMessage("Informe uma quantidade válida de pontos para resgate.");
      return;
    }

    setRedeemingLoyalty(true);
    setErrorMessage(null);
    setFeedbackMessage(null);

    const { error } = await supabase.rpc("redeem_loyalty_points", {
      p_quote_id: quote.id,
      p_points: parsedPoints,
      p_reason: "Resgate aplicado pelo painel de orçamentos"
    });

    setRedeemingLoyalty(false);

    if (error) {
      setErrorMessage(error.message || "Não foi possível aplicar o resgate de fidelidade.");
      return;
    }

    setRedeemPoints("");
    setFeedbackMessage("Resgate de fidelidade aplicado ao orçamento.");
    await loadQuotes(true);
    await loadSelectedQuoteDetails();
  }

  async function handleExportPdf(quote: QuoteRow, layout: QuotePdfLayout = "complete") {
    if (typeof window === "undefined") return;

    setErrorMessage(null);
    const items =
      selectedQuoteId === quote.id ? quoteItems : await fetchQuoteItemsForPdf(quote.id);

    if (!items) {
      return;
    }

    try {
      const { exportQuotePdf } = await import("@/lib/pdf-export");
      await exportQuotePdf(buildQuotePdfPayload(quote, items, layout));
    } catch (error) {
      console.error(error);
      setErrorMessage(
        layout === "simple"
          ? "Não foi possível gerar o PDF simplificado do orçamento."
          : "Não foi possível gerar o PDF completo do orçamento."
      );
    }
  }

  async function handleShareQuote(quote: QuoteRow, channel: QuoteShareChannel) {
    if (typeof window === "undefined") return;

    const context = resolveQuoteSnapshotContext(quote, clinicSettings, clinicName);
    const message = buildShareMessage(quote, {
      ...(clinicSettings ?? {}),
      name: context.clinicName
    } as ClinicQuoteSettings);
    const subject = buildQuoteEmailSubject({
      clinicName: context.clinicName,
      clinicEmail: normalizeOptionalValue(context.clinicEmail),
      clinicPhone: normalizeOptionalValue(context.clinicPhone),
      clinicWhatsappPhone: normalizeOptionalValue(context.clinicWhatsappPhone),
      customerName: context.customerName,
      petName: context.petName,
      quoteLabel: quoteNumberLabel(quote),
      totalLabel: formatCurrency(toNumber(quote.total)),
      validityLabel: quote.expires_at ? formatDate(quote.expires_at) : "Sem validade definida",
      notes: quote.notes
    });
    const recipient =
      channel === "whatsapp"
        ? normalizeOptionalValue(context.customerPhone) ?? ""
        : normalizeOptionalValue(context.customerEmail) ?? "";

    if (!recipient) {
      setErrorMessage(
        channel === "whatsapp"
          ? "Cliente sem telefone para envio via WhatsApp."
          : "Cliente sem e-mail para envio."
      );
      return;
    }

    setErrorMessage(null);
    setFeedbackMessage(null);
    setSharingQuoteId(quote.id);

    let feedback =
      channel === "whatsapp"
        ? "Orçamento encaminhado para WhatsApp."
        : "Orçamento encaminhado para e-mail.";

    try {
      if (channel === "whatsapp") {
        const waPhone = normalizeWhatsappPhone(recipient);
        if (waPhone.length < 12) {
          setErrorMessage("Telefone do cliente inválido para WhatsApp.");
          return;
        }

        if (includePdfOnWhatsapp) {
          const items =
            selectedQuoteId === quote.id ? quoteItems : await fetchQuoteItemsForPdf(quote.id);

          if (!items) {
            return;
          }

          try {
            const { createQuotePdfFile } = await import("@/lib/pdf-export");
            const pdfFile = await createQuotePdfFile(buildQuotePdfPayload(quote, items));
            const shareData: ShareData = {
              files: [pdfFile],
              title: subject,
              text: message
            };
            const navigatorWithShare = navigator as Navigator & {
              canShare?: (data?: ShareData) => boolean;
            };

            if (
              navigatorWithShare.share &&
              (!navigatorWithShare.canShare || navigatorWithShare.canShare(shareData))
            ) {
              try {
                await navigatorWithShare.share(shareData);
                feedback = "Escolha o WhatsApp na janela de compartilhamento para enviar o PDF.";
              } catch (error) {
                if (error instanceof DOMException && error.name === "AbortError") {
                  return;
                }

                downloadFile(pdfFile);
                window.open(
                  `https://wa.me/${waPhone}?text=${encodeURIComponent(
                    `${message}

PDF gerado automaticamente. Anexe o arquivo baixado a esta conversa antes de enviar.`
                  )}`,
                  "_blank",
                  "noopener,noreferrer"
                );
                feedback = "PDF baixado. Anexe o arquivo no WhatsApp para concluir o envio.";
              }
            } else {
              downloadFile(pdfFile);
              window.open(
                `https://wa.me/${waPhone}?text=${encodeURIComponent(
                  `${message}

PDF gerado automaticamente. Anexe o arquivo baixado a esta conversa antes de enviar.`
                )}`,
                "_blank",
                "noopener,noreferrer"
              );
              feedback = "PDF baixado. Anexe o arquivo no WhatsApp para concluir o envio.";
            }
          } catch (error) {
            console.error(error);
            setErrorMessage("Não foi possível preparar o PDF para o WhatsApp.");
            return;
          }
        } else {
          const response = await fetch("/api/quotes/share", {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              quoteId: quote.id,
              channel: "whatsapp"
            })
          });

          const result = (await response.json().catch(() => null)) as
            | { error?: string; message?: string }
            | null;

          if (!response.ok) {
            window.open(
              `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`,
              "_blank",
              "noopener,noreferrer"
            );
            feedback =
              "Envio automático indisponível. O WhatsApp Web foi aberto com a mensagem pronta para envio manual.";
          } else {
            feedback = result?.message ?? "Orçamento encaminhado para WhatsApp.";
            await loadSelectedQuoteDetails();
          }
        }
      } else {
        const response = await fetch("/api/quotes/share", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            quoteId: quote.id,
            channel: "email"
          })
        });

        const result = (await response.json().catch(() => null)) as
          | { error?: string; message?: string }
          | null;

        if (!response.ok) {
          setErrorMessage(result?.error ?? "Não foi possível enviar o orçamento por e-mail.");
          return;
        }

        feedback = result?.message ?? "Orçamento encaminhado para e-mail.";
        await loadSelectedQuoteDetails();
      }

      setFeedbackMessage(feedback);
    } finally {
      setSharingQuoteId(null);
    }
  }
  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Financeiro", "Orçamentos"]}
        title="Orçamentos"
        description={`Gestão completa de rascunhos, oficialização, envio e PDF da ${clinicName}.`}
        actions={
          <Button
            type="button"
            variant="secondary"
            onClick={() => void loadQuotes(true)}
            disabled={loading || refreshing}
          >
            <RefreshCw size={15} className={refreshing ? styles.spin : undefined} /> Atualizar
          </Button>
        }
      />

      <MobilePageActions
        primaryAction={
          <Button
            type="button"
            onClick={() => setActiveTab(canWriteQuotes ? "criar" : "consultar")}
            disabled={!canWriteQuotes}
          >
            Novo orçamento
          </Button>
        }
        secondaryActions={[
          <Button key="refresh" type="button" variant="secondary" onClick={() => void loadQuotes(true)} disabled={loading || refreshing}>
            <RefreshCw size={15} className={refreshing ? styles.spin : undefined} /> Atualizar
          </Button>,
          <Button key="filters" type="button" variant="secondary" onClick={() => setFiltersOpen(true)}>
            Filtros
          </Button>
        ]}
      />

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      {feedbackMessage ? <p className={styles.success}>{feedbackMessage}</p> : null}

      <Tabs
        value={activeTab}
        onChange={(value) => setActiveTab(value as QuotesViewTab)}
        options={viewTabOptions}
      />

      {activeTab === "criar" && canWriteQuotes ? (
        <section className={styles.flowSteps}>
        <article className={styles.flowStepCard}>
          <p className={styles.flowStepNumber}>Passo 1</p>
          <p className={styles.flowStepTitle}>Crie ou abra um rascunho</p>
          <p className={styles.flowStepText}>
            Selecione cliente e pet (opcional), depois clique em criar rascunho.
          </p>
        </article>
        <article className={styles.flowStepCard}>
          <p className={styles.flowStepNumber}>Passo 2</p>
          <p className={styles.flowStepTitle}>Adicione itens</p>
          <p className={styles.flowStepText}>
            Escolha tipo, busque o vínculo por autocomplete e confirme quantidade/preço.
          </p>
        </article>
        <article className={styles.flowStepCard}>
          <p className={styles.flowStepNumber}>Passo 3</p>
          <p className={styles.flowStepTitle}>Revise e oficialize</p>
          <p className={styles.flowStepText}>
            Gere PDF, envie por WhatsApp/E-mail e oficialize quando o rascunho estiver pronto.
          </p>
        </article>
        </section>
      ) : null}

      {activeTab === "consultar" ? (
        <section className={styles.kpiGrid}>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Total no filtro</p>
          <p className={styles.kpiValue}>{formatCurrency(kpis.totalValue)}</p>
        </article>
        <article className={styles.kpiCard}>
          <p className={styles.kpiLabel}>Rascunhos</p>
          <p className={styles.kpiValue}>{kpis.draftCount}</p>
        </article>
        </section>
      ) : null}

      {activeTab === "criar" ? (
        !canWriteQuotes ? (
        <EmptyState
          title="Acesso somente leitura"
          description="Seu perfil pode consultar e exportar orçamentos, mas não pode editar."
        />
      ) : (
        <Card>
          <CardHeader
            title="Novo orçamento (rascunho)"
            description="Crie um rascunho para ajustar itens e depois oficializar. Cliente, pet e contexto da clínica ficam congelados na criação."
          />
          <CardBody>
            <form className={styles.formGrid} onSubmit={handleCreateQuote}>
              <AutocompleteSelect
                id="quote-customer"
                label="Cliente"
                value={quoteCustomerId}
                selectedLabel={quoteCustomerLabel}
                onSelectedLabelChange={setQuoteCustomerLabel}
                onChange={(value) => {
                  setQuoteCustomerId(value);
                  setQuotePetId("");
                  setQuotePetLabel("");
                }}
                onSearch={searchCustomer}
                placeholder="Digite para buscar cliente"
                required
              />
              <AutocompleteSelect
                id="quote-pet"
                label="Pet"
                value={quotePetId}
                selectedLabel={quotePetLabel}
                onSelectedLabelChange={setQuotePetLabel}
                onChange={setQuotePetId}
                onSearch={searchPet}
                placeholder="Digite para buscar pet"
                disabled={!quoteCustomerId}
              />
              <Input
                id="quote-title"
                label="Título"
                value={quoteTitle}
                onChange={(event) => setQuoteTitle(event.target.value)}
                placeholder="Ex.: Plano vacinal anual"
              />
              <Input
                id="quote-expiration"
                type="date"
                label="Validade"
                value={quoteExpiresAt}
                onChange={(event) => setQuoteExpiresAt(event.target.value)}
              />
              <Textarea
                id="quote-notes"
                label="Observações"
                className={styles.fullWidth}
                value={quoteNotes}
                onChange={(event) => setQuoteNotes(event.target.value)}
                placeholder="Condições comerciais e observações gerais."
                rows={3}
              />
              <Input
                id="quote-additional-discount"
                type="number"
                step="0.01"
                min="0"
                label="Desconto adicional (R$)"
                value={quoteAdditionalDiscount}
                onChange={(event) => setQuoteAdditionalDiscount(event.target.value)}
              />
              <div className={`${styles.formActions} ${styles.fullWidth}`}>
                <Button type="submit" disabled={submittingQuote || loading}>
                  {submittingQuote ? "Salvando..." : "Criar rascunho"}
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
        )
      ) : null}

      {activeTab === "consultar" ? (
        <>
      <CollapsibleCardSection
        title="Carteira de orçamentos"
        description="Filtre e acione PDF, oficialização e envio direto."
        storageKey="orcamentos.carteira"
      >
          {isMobile ? (
            <div className={styles.mobileFilterSummary}>
              <div className={styles.mobileFilterChips}>
                {searchTerm.trim() ? <Badge variant="gray">{`Busca: ${searchTerm.trim()}`}</Badge> : null}
                {statusFilter !== "all" ? <Badge variant="gray">{`Status: ${statusLabel(statusFilter as QuoteStatus)}`}</Badge> : null}
                {!searchTerm.trim() && statusFilter === "all" ? <Badge variant="gray">Sem filtros ativos</Badge> : null}
              </div>
              <Button type="button" variant="secondary" onClick={() => setFiltersOpen(true)}>
                Abrir filtros
              </Button>
            </div>
          ) : null}
          {!isMobile ? <div className={styles.filtersGrid}>
            <Input
              id="quote-search"
              label="Buscar"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Número, título, cliente, pet ou status"
            />
            <Select
              id="quote-status"
              label="Status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { value: "all", label: "Todos" },
                { value: "draft", label: "Rascunho" },
                { value: "sent", label: "Enviado" },
                { value: "approved", label: "Aceito" },
                { value: "converted", label: "Convertido" },
                { value: "rejected", label: "Rejeitado" }
              ]}
            />
          </div> : null}

          <Drawer
            open={filtersOpen}
            title="Filtros"
            subtitle="Refine a carteira por busca e status."
            onClose={() => setFiltersOpen(false)}
            mobilePresentation="sheet"
            footer={
              <>
                <Button type="button" variant="ghost" onClick={() => setFiltersOpen(false)}>
                  Fechar
                </Button>
                {(searchTerm.trim() || statusFilter !== "all") ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setSearchTerm("");
                      setStatusFilter("all");
                      setFiltersOpen(false);
                    }}
                  >
                    Limpar filtros
                  </Button>
                ) : null}
              </>
            }
          >
            <div className={styles.mobileFilterSummary}>
              <Input
                id="quote-search-mobile"
                label="Buscar"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Número, título, cliente, pet ou status"
              />
              <Select
                id="quote-status-mobile"
                label="Status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                options={[
                  { value: "all", label: "Todos" },
                  { value: "draft", label: "Rascunho" },
                  { value: "sent", label: "Enviado" },
                  { value: "approved", label: "Aceito" },
                  { value: "converted", label: "Convertido" },
                  { value: "rejected", label: "Rejeitado" }
                ]}
              />
            </div>
          </Drawer>

          <DataTable
            data={filteredQuotes}
            getRowId={(row) => row.id}
            totalLabel={`${filteredQuotes.length} orçamento(s)`}
            emptyMessage={loading ? "Carregando orçamentos..." : "Nenhum orçamento encontrado."}
            mobileLayout={{
              title: (row) => quoteNumberLabel(row),
              subtitle: (row) => {
                const context = resolveQuoteSnapshotContext(row, clinicSettings, clinicName);
                return `${context.customerName} • ${context.petName}`;
              },
              badges: (row) => <Badge variant={statusVariant(row.status)}>{statusLabel(row.status)}</Badge>,
              fields: [
                { label: "Total", render: (row) => formatCurrency(toNumber(row.total)), hideIfEmpty: false },
                { label: "Criado em", render: (row) => formatDateTime(row.created_at), hideIfEmpty: false }
              ],
              actions: (row) => (
                <div className={styles.consultActions}>
                  <Button type="button" variant="secondary" size="sm" onClick={() => openQuotePanel(row, "view")}>
                    Visualizar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => openQuotePanel(row, "edit")}
                    disabled={!canWriteQuotes || row.status !== "draft"}
                  >
                    Editar
                  </Button>
                  {canWriteQuotes && canDeleteQuote(row.status) ? (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => void handleAskDeleteQuote(row)}
                      disabled={deletingQuoteId === row.id}
                    >
                      <Trash2 size={14} /> {deletingQuoteId === row.id ? "Excluindo..." : "Excluir"}
                    </Button>
                  ) : null}
                </div>
              )
            }}
            columns={[
              {
                key: "quote_number",
                header: "Orçamento",
                render: (row) => (
                  <div className={styles.entityCell}>
                    <strong>{quoteNumberLabel(row)}</strong>
                    <span>{formatDateTime(row.created_at)}</span>
                  </div>
                )
              },
              {
                key: "customers",
                header: "Cliente/Pet",
                render: (row) => {
                  const context = resolveQuoteSnapshotContext(row, clinicSettings, clinicName);
                  return (
                    <div className={styles.entityCell}>
                      <strong>{context.customerName}</strong>
                      <span>{context.petName}</span>
                    </div>
                  );
                }
              },
              {
                key: "status",
                header: "Status",
                render: (row) => <Badge variant={statusVariant(row.status)}>{statusLabel(row.status)}</Badge>
              },
              {
                key: "total",
                header: "Total",
                render: (row) => formatCurrency(toNumber(row.total))
              },
              {
                key: "id",
                header: "Ações",
                render: (row) => (
                  <div className={styles.consultActions}>
                    <Button type="button" variant="secondary" size="sm" onClick={() => openQuotePanel(row, "view")}>
                      Visualizar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openQuotePanel(row, "edit")}
                      disabled={!canWriteQuotes || row.status !== "draft"}
                    >
                      Editar
                    </Button>
                    {canWriteQuotes && canDeleteQuote(row.status) ? (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => void handleAskDeleteQuote(row)}
                        disabled={deletingQuoteId === row.id}
                      >
                        <Trash2 size={14} />{" "}
                        {deletingQuoteId === row.id ? "Excluindo..." : "Excluir"}
                      </Button>
                    ) : null}
                  </div>
                )
              }
            ]}
          />
      </CollapsibleCardSection>

      {!selectedQuote || !quotePanelMode ? (
        <EmptyState
          title="Selecione um orçamento"
          description="Use os botões Visualizar ou Editar para abrir os detalhes do orçamento."
        />
      ) : null}

      {selectedQuote && quotePanelMode ? (
      <Modal
        open={Boolean(selectedQuote && quotePanelMode)}
        title={`Detalhes do orçamento ${quoteNumberLabel(selectedQuote)}`}
        mobilePresentation="full-screen"
        mobileSubtitle="Consulte itens, compartilhamento, fidelidade e histórico sem perder o contexto do orçamento."
        onClose={closeQuotePanel}
        panelClassName={styles.quoteModalPanel}
        bodyClassName={styles.quoteModalBody}
      >
          <div className={styles.quoteModalContent}>
          <Card>
            <CardHeader
              title={`Detalhes do orçamento ${quoteNumberLabel(selectedQuote)}`}
              description="Rascunhos podem ser editados antes da oficialização, mas o contexto original do orçamento fica congelado."
            />
            <CardBody>
              <div className={styles.quoteMeta}>
                <Badge variant={statusVariant(selectedQuote.status)}>
                  {statusLabel(selectedQuote.status)}
                </Badge>
                <span>Total {formatCurrency(toNumber(selectedQuote.total))}</span>
                <span>Validade {formatDate(selectedQuote.expires_at)}</span>
              </div>

              <div className={styles.detailActions}>
                <Button
                  type="button"
                  size="sm"
                  className={styles.actionPrimary}
                  onClick={() => void handleExportPdf(selectedQuote, "complete")}
                >
                  <Download size={14} /> PDF completo
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleExportPdf(selectedQuote, "simple")}
                >
                  <Download size={14} /> PDF simples
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className={styles.actionWhatsapp}
                  onClick={() => void handleShareQuote(selectedQuote, "whatsapp")}
                  disabled={!canShareQuotes || sharingQuoteId === selectedQuote.id}
                >
                  <MessageCircle size={14} />{" "}
                  {sharingQuoteId === selectedQuote.id
                    ? "Preparando..."
                    : includePdfOnWhatsapp
                      ? "WhatsApp + PDF"
                      : "WhatsApp"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className={styles.actionEmail}
                  onClick={() => void handleShareQuote(selectedQuote, "email")}
                  disabled={!canShareQuotes || sharingQuoteId === selectedQuote.id}
                >
                  <Mail size={14} />{" "}
                  {sharingQuoteId === selectedQuote.id ? "Enviando..." : "E-mail"}
                </Button>
                {canWriteQuotes && selectedQuote.status === "draft" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className={styles.actionAccent}
                    onClick={() => void updateQuoteStatus(selectedQuote, "sent")}
                    disabled={processingQuoteId === selectedQuote.id}
                  >
                    <Send size={14} /> Oficializar
                  </Button>
                ) : null}
                {canWriteQuotes && selectedQuote.status === "sent" ? (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className={styles.actionAccent}
                      onClick={() => void updateQuoteStatus(selectedQuote, "approved")}
                      disabled={processingQuoteId === selectedQuote.id}
                    >
                      <CheckCircle2 size={14} /> Marcar como aceito
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => void updateQuoteStatus(selectedQuote, "rejected")}
                      disabled={processingQuoteId === selectedQuote.id}
                    >
                      <XCircle size={14} /> Rejeitar
                    </Button>
                  </>
                ) : null}
                {canConvertQuotes && selectedQuote.status === "approved" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className={styles.actionAccent}
                    onClick={() => void updateQuoteStatus(selectedQuote, "converted")}
                    disabled={processingQuoteId === selectedQuote.id}
                  >
                    Converter
                  </Button>
                ) : null}
                {canManageDraftSelectedQuote ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className={styles.actionEdit}
                    onClick={() => setQuotePanelMode(isEditingSelectedQuote ? "view" : "edit")}
                  >
                    {isEditingSelectedQuote ? "Somente visualização" : "Editar orçamento"}
                  </Button>
                ) : null}
                {canDeleteSelectedQuote && selectedQuote ? (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => void handleAskDeleteQuote(selectedQuote)}
                    disabled={deletingQuoteId === selectedQuote.id}
                  >
                    <Trash2 size={14} />{" "}
                    {deletingQuoteId === selectedQuote.id ? "Excluindo..." : "Excluir"}
                  </Button>
                ) : null}
                <Button type="button" variant="ghost" size="sm" onClick={closeQuotePanel}>
                  Fechar
                </Button>
              </div>
              <label className={styles.shareOption}>
                <input
                  type="checkbox"
                  checked={includePdfOnWhatsapp}
                  onChange={(event) => setIncludePdfOnWhatsapp(event.target.checked)}
                />
                <span>Incluir PDF no envio por WhatsApp</span>
              </label>
              <p className={styles.shareHint}>
                Se o navegador não permitir anexar automaticamente, o PDF será baixado para envio manual.
              </p>

              {isEditingSelectedQuote ? (
                <form className={styles.formGrid} onSubmit={handleSaveQuoteDetails}>
                  <div className={`${styles.readOnlyInfo} ${styles.fullWidth}`}>
                    <p>
                      <strong>Cliente fixado na criacao:</strong>{" "}
                      {selectedQuoteContext?.customerName ?? "Não informado"}
                    </p>
                    <p>
                      <strong>Pet fixado na criacao:</strong>{" "}
                      {selectedQuoteContext?.petName ?? "Sem pet"}
                    </p>
                    <p>
                      <strong>Contexto congelado em:</strong>{" "}
                      {formatDateTime(selectedQuote.created_at)}
                    </p>
                    <p>
                      <strong>Regra:</strong> cliente, pet e dados da clínica usados no PDF e no
                      envio não acompanham alterações futuras do cadastro.
                    </p>
                  </div>
                  <Input
                    id="detail-title"
                    label="Título"
                    value={detailTitle}
                    onChange={(event) => setDetailTitle(event.target.value)}
                    placeholder="Título comercial do orçamento"
                  />
                  <Input
                    id="detail-expiration"
                    type="date"
                    label="Validade"
                    value={detailExpiresAt}
                    onChange={(event) => setDetailExpiresAt(event.target.value)}
                  />
                  <Input
                    id="detail-additional-discount"
                    type="number"
                    step="0.01"
                    min="0"
                    label="Desconto adicional (R$)"
                    value={detailAdditionalDiscount}
                    onChange={(event) => setDetailAdditionalDiscount(event.target.value)}
                  />
                  <Textarea
                    id="detail-notes"
                    label="Observações"
                    className={styles.fullWidth}
                    value={detailNotes}
                    onChange={(event) => setDetailNotes(event.target.value)}
                    placeholder="Informações adicionais para cliente."
                    rows={3}
                  />
                  <div className={styles.formActions}>
                    <Button type="submit" disabled={savingQuoteDetails}>
                      {savingQuoteDetails ? "Salvando..." : "Salvar dados do orçamento"}
                    </Button>
                  </div>
                </form>
              ) : (
                <div className={styles.readOnlyInfo}>
                  <p>
                    <strong>Cliente:</strong>{" "}
                    {selectedQuoteContext?.customerName ?? "Não informado"}
                  </p>
                  <p>
                    <strong>Documento:</strong> {selectedQuoteContext?.customerDocument ?? "-"}
                  </p>
                  <p>
                    <strong>Pet:</strong> {selectedQuoteContext?.petName ?? "Sem pet"}
                  </p>
                  <p>
                    <strong>Contexto congelado em:</strong> {formatDateTime(selectedQuote.created_at)}
                  </p>
                  <p>
                    <strong>Título:</strong> {selectedQuote.title ?? "-"}
                  </p>
                  <p>
                    <strong>Validade:</strong> {formatDate(selectedQuote.expires_at)}
                  </p>
                  <p>
                    <strong>Observações:</strong> {selectedQuote.notes ?? "-"}
                  </p>
                  <p>
                    <strong>Desconto adicional:</strong>{" "}
                    {formatCurrency(toNumber(selectedQuote.loyalty_discount))}
                  </p>
                </div>
              )}
            </CardBody>
          </Card>

          <CollapsibleCardSection
              title="Itens do orçamento"
              description={
                editingItemId
                  ? "Editando item selecionado. Revise dados e salve."
                  : "Fluxo simples: escolha o tipo, selecione o vínculo e confirme os valores."
              }
              storageKey="orcamentos.itens"
          >
              {isEditingSelectedQuote ? (
                <form className={styles.itemForm} onSubmit={handleAddQuoteItem}>
                  <div className={styles.itemTypeSection}>
                    <p className={styles.itemSectionLabel}>1. Escolha o tipo de item</p>
                    <div className={styles.itemTypeSwitch}>
                      {ITEM_TYPE_ORDER.map((type) => {
                        const config = itemTypeConfig(type);
                        const isActive = itemType === type;
                        return (
                          <button
                            key={type}
                            type="button"
                            className={`${styles.itemTypeChip}${isActive ? ` ${styles.itemTypeChipActive}` : ""}`}
                            onClick={() => handleChangeItemType(type)}
                          >
                            {config.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className={styles.itemTypeHint}>{activeItemTypeConfig.stepHint}</p>
                  </div>

                  {itemType !== "reward" ? (
                    <AutocompleteSelect
                      id="item-reference"
                      className={styles.fullWidth}
                      label={`2. ${activeItemTypeConfig.referenceLabel}`}
                      value={itemReferenceId}
                      selectedLabel={itemReferenceLabel}
                      onSelectedLabelChange={setItemReferenceLabel}
                      onChange={setItemReferenceId}
                      onSearch={searchItemReference}
                      placeholder={activeItemTypeConfig.referencePlaceholder}
                      required
                    />
                  ) : (
                    <div className={styles.fullWidth}>
                      <Input
                        id="item-reference-disabled"
                        label={`2. ${activeItemTypeConfig.referenceLabel}`}
                        value={activeItemTypeConfig.referencePlaceholder}
                        disabled
                      />
                    </div>
                  )}

                  <div className={styles.itemNumbersGrid}>
                    <Input
                      id="item-quantity"
                      type="number"
                      step="0.001"
                      min="0.001"
                      label="3. Quantidade"
                      helpText={activeItemTypeConfig.quantityHelp}
                      value={itemQuantity}
                      onChange={(event) => setItemQuantity(event.target.value)}
                      required
                    />
                    <Input
                      id="item-price"
                      type="number"
                      step="0.01"
                      min="0"
                      label="Preço unitário (R$)"
                      value={itemUnitPrice}
                      onChange={(event) => setItemUnitPrice(event.target.value)}
                      required
                    />
                    <Input
                      id="item-discount"
                      type="number"
                      step="0.01"
                      min="0"
                      label="Desconto do item (R$)"
                      value={itemDiscount}
                      onChange={(event) => setItemDiscount(event.target.value)}
                      required
                    />
                  </div>

                  <div className={styles.fullWidth}>
                    <Textarea
                      id="item-description"
                      label="Descrição no PDF (opcional)"
                      value={itemDescription}
                      onChange={(event) => setItemDescription(event.target.value)}
                      placeholder={activeItemTypeConfig.descriptionPlaceholder}
                      rows={2}
                    />
                  </div>

                  <div className={styles.itemFooter}>
                    <div className={styles.itemPreview}>
                      <p className={styles.itemPreviewLabel}>Prévia do item</p>
                      <p className={styles.itemPreviewTotal}>{formatCurrency(itemPreview.total)}</p>
                      <p className={styles.itemPreviewText}>
                        {itemPreview.quantity.toFixed(3)} x {formatCurrency(itemPreview.unitPrice)} -{" "}
                        {formatCurrency(itemPreview.discount)}
                      </p>
                    </div>
                    <div className={styles.formActions}>
                      <Button type="submit" disabled={submittingItem || loadingDetails}>
                        {submittingItem
                          ? editingItemId
                            ? "Salvando..."
                            : "Adicionando..."
                          : editingItemId
                            ? "Salvar alterações"
                            : `Adicionar ${activeItemTypeConfig.label.toLowerCase()}`}
                      </Button>
                      {editingItemId ? (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={resetItemForm}
                          disabled={submittingItem}
                        >
                          Cancelar edição
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </form>
              ) : (
                <p className={styles.muted}>
                  Itens ficam bloqueados após oficialização do orçamento.
                </p>
              )}

              <DataTable
                data={quoteItems}
                getRowId={(row) => row.id}
                totalLabel={`${quoteItems.length} item(ns)`}
                emptyMessage={loadingDetails ? "Carregando itens..." : "Nenhum item cadastrado."}
                columns={[
                  {
                    key: "description",
                    header: "Descrição",
                    render: (row) => (
                      <div className={styles.entityCell}>
                        <strong>{resolveQuoteItemName(row)}</strong>
                        <span>{itemTypeLabel(row.item_type)}</span>
                      </div>
                    )
                  },
                  {
                    key: "quantity",
                    header: "Qtd",
                    render: (row) => toNumber(row.quantity).toFixed(3)
                  },
                  {
                    key: "unit_price",
                    header: "Unitário",
                    render: (row) => formatCurrency(toNumber(row.unit_price))
                  },
                  {
                    key: "item_discount",
                    header: "Desconto",
                    render: (row) => formatCurrency(toNumber(row.item_discount))
                  },
                  {
                    key: "line_total",
                    header: "Total",
                    render: (row) => formatCurrency(toNumber(row.line_total))
                  },
                  {
                    key: "id",
                    header: "Ações",
                    render: (row) =>
                      isEditingSelectedQuote ? (
                        <div className={styles.actionsInline}>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => handleStartEditQuoteItem(row)}
                            disabled={deletingItemId === row.id || submittingItem}
                          >
                            Editar
                          </Button>
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            onClick={() => void handleDeleteQuoteItem(row.id)}
                            disabled={deletingItemId === row.id || submittingItem}
                          >
                            Remover
                          </Button>
                        </div>
                      ) : (
                        "-"
                      )
                  }
                ]}
              />
          </CollapsibleCardSection>

          {canUseLoyalty && selectedQuote ? (
            <Card>
              <CardHeader
                title="Fidelidade do cliente"
                description="Saldo atual, resgates aplicados e uso de pontos no orçamento."
              />
              <CardBody>
                <div className={styles.loyaltyGrid}>
                  <div className={styles.loyaltyBox}>
                    <p className={styles.itemPreviewLabel}>Saldo disponível</p>
                    <p className={styles.itemPreviewTotal}>{loyaltyAccount?.points_balance ?? 0} pts</p>
                    <p className={styles.muted}>Total resgatado: {loyaltyAccount?.lifetime_redeemed ?? 0} pts</p>
                  </div>
                  <div className={styles.loyaltyBox}>
                    <p className={styles.itemPreviewLabel}>Aplicar resgate</p>
                    <div className={styles.actionsInline}>
                      <Input id="quote-redeem-points" label="Pontos" value={redeemPoints} onChange={(event) => setRedeemPoints(event.target.value)} placeholder="Ex.: 250" />
                      <Button type="button" onClick={() => void handleRedeemLoyalty(selectedQuote)} disabled={!canUseLoyalty || selectedQuote.status !== "approved" || redeemingLoyalty}>
                        {redeemingLoyalty ? "Aplicando..." : "Aplicar pontos"}
                      </Button>
                    </div>
                    <p className={styles.muted}>Disponível apenas para orçamentos aceitos e antes da conversão.</p>
                  </div>
                </div>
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
                      {formatCurrency(toNumber(effectiveLoyaltyRule.redeem_value_per_point))} por ponto.
                    </span>
                  ) : (
                    <span className={styles.muted}>
                      Configure uma regra padrão ativa para habilitar acúmulo e resgate desse cliente.
                    </span>
                  )}
                </div>
                {loyaltyRedemptions.length > 0 ? (
                  <DataTable
                    data={loyaltyRedemptions}
                    getRowId={(row) => row.id}
                    totalLabel={`${loyaltyRedemptions.length} resgate(s)`}
                    emptyMessage="Nenhum resgate aplicado."
                    columns={[
                      { key: "points_spent", header: "Pontos", render: (row) => `${row.points_spent} pts` },
                      { key: "monetary_discount", header: "Desconto", render: (row) => formatCurrency(toNumber(row.monetary_discount)) },
                      { key: "status", header: "Status", render: (row) => row.status },
                      { key: "created_at", header: "Aplicado em", render: (row) => formatDateTime(row.created_at) }
                    ]}
                  />
                ) : null}
              </CardBody>
            </Card>
          ) : null}

          {shareHistory.length > 0 ? (
            <CollapsibleCardSection
              title="Histórico de envio"
              description="Registros de envios diretos para WhatsApp e e-mail."
              storageKey="orcamentos.historico-envio"
            >
                <DataTable
                  data={shareHistory}
                  getRowId={(row) => row.id}
                  totalLabel={`${shareHistory.length} envio(s)`}
                  emptyMessage={loadingDetails ? "Carregando envios..." : "Nenhum envio registrado."}
                  columns={[
                    {
                      key: "channel",
                      header: "Canal",
                      render: (row) => shareChannelLabel(row.channel)
                    },
                    {
                      key: "recipient",
                      header: "Destino",
                      render: (row) => row.recipient
                    },
                    {
                      key: "delivery_status",
                      header: "Status",
                      render: (row) => shareDeliveryLabel(row.delivery_status)
                    },
                    {
                      key: "sent_at",
                      header: "Enviado em",
                      render: (row) => formatDateTime(row.sent_at)
                    }
                  ]}
                />
            </CollapsibleCardSection>
          ) : null}
          </div>
        </Modal>
      ) : null}

      <Modal
        open={Boolean(quotePendingDeletion)}
        title="Confirmar exclusão"
        mobilePresentation="sheet"
        onClose={() => {
          if (!deletingQuoteId) {
            setQuotePendingDeletion(null);
          }
        }}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setQuotePendingDeletion(null)}
              disabled={Boolean(deletingQuoteId)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => void handleConfirmDeleteQuote()}
              disabled={Boolean(deletingQuoteId)}
            >
              <Trash2 size={14} />{" "}
              {deletingQuoteId === quotePendingDeletion?.id ? "Excluindo..." : "Excluir orçamento"}
            </Button>
          </>
        }
      >
        {quotePendingDeletion ? (
          <div className={styles.deleteConfirmContent}>
            <p className={styles.deleteConfirmText}>
              Você está prestes a excluir o orçamento <strong>{quoteNumberLabel(quotePendingDeletion)}</strong>.
            </p>
            <div className={styles.deleteConfirmMeta}>
              <span>
                <strong>Cliente:</strong>{" "}
                {resolveQuoteSnapshotContext(quotePendingDeletion, clinicSettings, clinicName).customerName}
              </span>
              <span>
                <strong>Status:</strong> {statusLabel(quotePendingDeletion.status)}
              </span>
              <span>
                <strong>Total:</strong> {formatCurrency(toNumber(quotePendingDeletion.total))}
              </span>
            </div>
            <p className={styles.deleteConfirmNotice}>
              Essa ação remove também os itens do orçamento e o histórico de envios vinculados. Não é possível desfazer.
            </p>
          </div>
        ) : null}
      </Modal>
        </>
      ) : null}
    </div>
  );
}
