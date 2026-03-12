"use client";

import { CircleHelp, RefreshCw } from "lucide-react";
import { FormEvent, ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import {
  AutocompleteSelect,
  Badge,
  Button,
  CollapsibleCardSection,
  DataTable,
  Input,
  Select,
  Textarea,
  Tooltip,
  Tabs
} from "@/components/ui";
import {
  catalogKindBadgeVariant,
  describeCatalogItemKind,
  groomingCatalogKindLabel,
  isStockTrackedCatalogKind,
  type CatalogKind,
  type GroomingCatalogKind
} from "@/lib/catalog";
import { searchCatalogItemOptions, searchCustomerOptions, searchPackageOptions } from "@/lib/fk-autocomplete";
import {
  activeLoyaltyRules,
  type LoyaltyRuleOption
} from "@/lib/loyalty";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./catalogo.module.css";

type TabKey = "catalogo" | "pacotes" | "fidelidade";
type RewardType = "discount" | "service" | "voucher";

interface CatalogItemRow {
  id: string;
  kind: CatalogKind;
  grooming_service_kind: GroomingCatalogKind | null;
  sku: string | null;
  name: string;
  sale_price: number | string | null;
  track_stock: boolean;
  current_stock: number | string | null;
  unit: string;
  is_active: boolean;
}

interface PackageRow {
  id: string;
  code: string | null;
  name: string;
  validity_days: number | null;
  fixed_points_bonus: number | null;
  total_price: number | string | null;
  is_active: boolean;
}

interface PackageItemRow {
  id: string;
  package_id: string;
  catalog_item_id: string;
  quantity: number | string;
  unit_price: number | string;
}

interface LoyaltyRuleRow {
  id: string;
  name: string;
  points_factor: number | string;
  package_multiplier: number | string;
  redeem_percent_cap: number | string;
  redeem_value_per_point: number | string;
  expiration_days: number;
  is_active: boolean;
  is_default: boolean;
}

interface LoyaltyRewardRow {
  id: string;
  name: string;
  reward_type: RewardType;
  points_cost: number;
  discount_value: number | string | null;
  is_active: boolean;
}

interface LoyaltyAccountPreviewRow {
  id: string;
  points_balance: number | string;
  lifetime_earned: number | string;
  lifetime_redeemed: number | string;
}

interface PackageTableRow extends PackageRow {
  items_count: number;
}

interface CatalogoPanelProps {
  clinicId: string;
  clinicName: string;
  currentUserId: string;
  canAdjustLoyalty: boolean;
  canManageCatalog: boolean;
  canManagePackages: boolean;
  canManageLoyalty: boolean;
  canManageStock: boolean;
  canReadStock: boolean;
  initialData: {
    catalogItems: CatalogItemRow[];
    packages: PackageRow[];
    packageItems: PackageItemRow[];
    loyaltyRules: LoyaltyRuleRow[];
    loyaltyRewards: LoyaltyRewardRow[];
    errorMessage: string | null;
  };
}

function toNumber(value: number | string | null | undefined) {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

function parseDecimal(value: string) {
  const normalized = value.replace(",", ".").trim();
  if (!normalized) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  return parsed;
}

function parseInteger(value: string) {
  const normalized = value.trim();
  if (!normalized) return null;
  if (!/^\d+$/.test(normalized)) return null;
  const parsed = Number(normalized);
  if (!Number.isSafeInteger(parsed)) return null;
  return parsed;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  }).format(value);
}

function kindLabel(kind: CatalogKind) {
  return kind === "product" ? "Produto" : "Serviço";
}

function rewardTypeLabel(type: RewardType) {
  if (type === "discount") return "Desconto";
  if (type === "service") return "Serviço";
  return "Voucher";
}

function isDuplicateKeyError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: string };
  return candidate.code === "23505";
}

interface HelpFieldProps {
  id: string;
  label: string;
  helpText: string;
  children: ReactNode;
}

function HelpField({ id, label, helpText, children }: HelpFieldProps) {
  return (
    <div className={styles.helpField}>
      <div className={styles.helpLabelRow}>
        <label htmlFor={id} className={styles.helpLabel}>
          {label}
        </label>
        <Tooltip content={helpText}>
          <button type="button" className={styles.helpButton} aria-label={`Ajuda: ${label}`}>
            <CircleHelp size={13} />
          </button>
        </Tooltip>
      </div>
      {children}
    </div>
  );
}

export function CatalogoPanel({
  clinicId,
  clinicName,
  currentUserId,
  canAdjustLoyalty,
  canManageCatalog,
  canManagePackages,
  canManageLoyalty,
  canManageStock,
  canReadStock,
  initialData
}: CatalogoPanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [tab, setTab] = useState<TabKey>("catalogo");
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialData.errorMessage);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [processingCatalogId, setProcessingCatalogId] = useState<string | null>(null);
  const [processingPackageId, setProcessingPackageId] = useState<string | null>(null);
  const [processingRewardId, setProcessingRewardId] = useState<string | null>(null);
  const [processingLoyaltyRuleId, setProcessingLoyaltyRuleId] = useState<string | null>(null);

  const [catalogItems, setCatalogItems] = useState<CatalogItemRow[]>(initialData.catalogItems);
  const [packages, setPackages] = useState<PackageRow[]>(initialData.packages);
  const [packageItems, setPackageItems] = useState<PackageItemRow[]>(initialData.packageItems);
  const [loyaltyRules, setLoyaltyRules] = useState<LoyaltyRuleRow[]>(initialData.loyaltyRules);
  const [loyaltyRewards, setLoyaltyRewards] = useState<LoyaltyRewardRow[]>(initialData.loyaltyRewards);

  const [itemName, setItemName] = useState("");
  const [itemKind, setItemKind] = useState<CatalogKind>("product");
  const [itemGroomingKind, setItemGroomingKind] = useState<GroomingCatalogKind>("bath");
  const [itemSku, setItemSku] = useState("");
  const [itemSalePrice, setItemSalePrice] = useState("");
  const [itemTrackStock, setItemTrackStock] = useState(true);
  const [itemInitialStock, setItemInitialStock] = useState("");
  const [itemUnit, setItemUnit] = useState("un");
  const [editingCatalogItemId, setEditingCatalogItemId] = useState<string | null>(null);

  const [packageName, setPackageName] = useState("");
  const [packageCode, setPackageCode] = useState("");
  const [packageValidityDays, setPackageValidityDays] = useState("");
  const [packageBonus, setPackageBonus] = useState("");
  const [editingPackageId, setEditingPackageId] = useState<string | null>(null);

  const [selectedPackageId, setSelectedPackageId] = useState("");
  const [selectedPackageLabel, setSelectedPackageLabel] = useState("");
  const [selectedCatalogItemId, setSelectedCatalogItemId] = useState("");
  const [selectedCatalogItemLabel, setSelectedCatalogItemLabel] = useState("");
  const [selectedQuantity, setSelectedQuantity] = useState("1");
  const [selectedUnitPrice, setSelectedUnitPrice] = useState("");
  const [editingPackageItemId, setEditingPackageItemId] = useState<string | null>(null);

  const [editingLoyaltyRuleId, setEditingLoyaltyRuleId] = useState<string | null>(null);
  const [ruleName, setRuleName] = useState("");
  const [rulePointsFactor, setRulePointsFactor] = useState("1");
  const [rulePackageMultiplier, setRulePackageMultiplier] = useState("1.2");
  const [ruleRedeemPercentCap, setRuleRedeemPercentCap] = useState("20");
  const [ruleRedeemValuePerPoint, setRuleRedeemValuePerPoint] = useState("0.01");
  const [ruleExpirationDays, setRuleExpirationDays] = useState("365");
  const [ruleIsActive, setRuleIsActive] = useState(true);
  const [ruleIsDefault, setRuleIsDefault] = useState(true);

  const [rewardName, setRewardName] = useState("");
  const [rewardType, setRewardType] = useState<RewardType>("discount");
  const [rewardPointsCost, setRewardPointsCost] = useState("");
  const [rewardDiscountValue, setRewardDiscountValue] = useState("");

  const [selectedLoyaltyCustomerId, setSelectedLoyaltyCustomerId] = useState("");
  const [selectedLoyaltyCustomerLabel, setSelectedLoyaltyCustomerLabel] = useState("");
  const [manualPointsAmount, setManualPointsAmount] = useState("");
  const [manualPointsReason, setManualPointsReason] = useState("");
  const [selectedCustomerLoyalty, setSelectedCustomerLoyalty] = useState<LoyaltyAccountPreviewRow | null>(null);
  const [loadingSelectedCustomerLoyalty, setLoadingSelectedCustomerLoyalty] = useState(false);
  const [applyingManualPoints, setApplyingManualPoints] = useState(false);

  function resetCatalogForm() {
    setEditingCatalogItemId(null);
    setItemName("");
    setItemKind("product");
    setItemGroomingKind("bath");
    setItemSku("");
    setItemSalePrice("");
    setItemTrackStock(true);
    setItemInitialStock("");
    setItemUnit("un");
  }

  function resetLoyaltyRuleForm() {
    setEditingLoyaltyRuleId(null);
    setRuleName("");
    setRulePointsFactor("1");
    setRulePackageMultiplier("1.2");
    setRuleRedeemPercentCap("20");
    setRuleRedeemValuePerPoint("0.01");
    setRuleExpirationDays("365");
    setRuleIsActive(true);
    setRuleIsDefault(loyaltyRules.length === 0);
  }

  function resetPackageForm() {
    setEditingPackageId(null);
    setPackageName("");
    setPackageCode("");
    setPackageValidityDays("");
    setPackageBonus("");
  }

  function resetPackageItemForm(keepPackageContext = true) {
    setEditingPackageItemId(null);
    if (!keepPackageContext) {
      setSelectedPackageId("");
      setSelectedPackageLabel("");
    }
    setSelectedCatalogItemId("");
    setSelectedCatalogItemLabel("");
    setSelectedQuantity("1");
    setSelectedUnitPrice("");
  }

  const loadData = useCallback(
    async (showRefresh: boolean) => {
      if (!supabase) {
        setErrorMessage(
          "Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY."
        );
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (showRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMessage(null);

      const stockAware = canManageStock || canReadStock;
      const [catalogResult, packagesResult, packageItemsResult, loyaltyRulesResult, loyaltyRewardsResult] =
        await Promise.all([
          supabase
            .from("catalog_items")
            .select(
              "id, kind, grooming_service_kind, sku, name, sale_price, track_stock, current_stock, unit, is_active"
            )
            .eq("clinic_id", clinicId)
            .order("name", { ascending: true }),
          supabase
            .from("packages")
            .select("id, code, name, validity_days, fixed_points_bonus, total_price, is_active")
            .eq("clinic_id", clinicId)
            .order("name", { ascending: true }),
          supabase
            .from("package_items")
            .select("id, package_id, catalog_item_id, quantity, unit_price")
            .eq("clinic_id", clinicId)
            .order("created_at", { ascending: false }),
          supabase
            .from("loyalty_rules")
            .select(
              "id, name, points_factor, package_multiplier, redeem_percent_cap, redeem_value_per_point, expiration_days, is_active, is_default"
            )
            .eq("clinic_id", clinicId)
            .order("is_default", { ascending: false })
            .order("name", { ascending: true }),
          supabase
            .from("loyalty_rewards")
            .select("id, name, reward_type, points_cost, discount_value, is_active")
            .eq("clinic_id", clinicId)
            .order("name", { ascending: true })
        ]);

      if (
        catalogResult.error ||
        packagesResult.error ||
        packageItemsResult.error ||
        loyaltyRulesResult.error ||
        loyaltyRewardsResult.error
      ) {
        setErrorMessage("Não foi possível carregar dados do módulo.");
      }

      setCatalogItems((catalogResult.data ?? []) as CatalogItemRow[]);
      setPackages((packagesResult.data ?? []) as PackageRow[]);
      setPackageItems((packageItemsResult.data ?? []) as PackageItemRow[]);
      setLoyaltyRules((loyaltyRulesResult.data ?? []) as LoyaltyRuleRow[]);
      setLoyaltyRewards((loyaltyRewardsResult.data ?? []) as LoyaltyRewardRow[]);

      if (!stockAware) {
        // no-op, keeps props used and allows read-only views without stock section.
      }

      setLoading(false);
      setRefreshing(false);
    },
    [canManageStock, canReadStock, clinicId, supabase]
  );

  useEffect(() => {
    setCatalogItems(initialData.catalogItems);
    setPackages(initialData.packages);
    setPackageItems(initialData.packageItems);
    setLoyaltyRules(initialData.loyaltyRules);
    setLoyaltyRewards(initialData.loyaltyRewards);
    setLoading(false);
    setRefreshing(false);
    setErrorMessage(initialData.errorMessage);
    setSuccessMessage(null);
  }, [
    initialData.catalogItems,
    initialData.errorMessage,
    initialData.loyaltyRewards,
    initialData.loyaltyRules,
    initialData.packageItems,
    initialData.packages
  ]);

  useEffect(() => {
    setTab("catalogo");
    resetCatalogForm();
    resetPackageForm();
    resetPackageItemForm(false);
    setEditingLoyaltyRuleId(null);
    setRuleName("");
    setRulePointsFactor("1");
    setRulePackageMultiplier("1.2");
    setRuleRedeemPercentCap("20");
    setRuleRedeemValuePerPoint("0.01");
    setRuleExpirationDays("365");
    setRuleIsActive(true);
    setRuleIsDefault(initialData.loyaltyRules.length === 0);
    setSelectedLoyaltyCustomerId("");
    setSelectedLoyaltyCustomerLabel("");
    setManualPointsAmount("");
    setManualPointsReason("");
    setSelectedCustomerLoyalty(null);
    setLoadingSelectedCustomerLoyalty(false);
    setErrorMessage(initialData.errorMessage);
    setSuccessMessage(null);
    setProcessingCatalogId(null);
    setProcessingPackageId(null);
    setProcessingRewardId(null);
    setProcessingLoyaltyRuleId(null);
  }, [clinicId, initialData.errorMessage, initialData.loyaltyRules.length]);

  useEffect(() => {
    if (editingLoyaltyRuleId) return;
    setRuleIsDefault(loyaltyRules.length === 0);
  }, [editingLoyaltyRuleId, loyaltyRules.length]);

  useEffect(() => {
    if (!selectedCatalogItemId || selectedUnitPrice.trim()) return;
    const selectedItem = catalogItems.find((item) => item.id === selectedCatalogItemId);
    if (!selectedItem) return;
    setSelectedUnitPrice(String(toNumber(selectedItem.sale_price)));
  }, [catalogItems, selectedCatalogItemId, selectedUnitPrice]);

  const packageRows = useMemo(() => {
    const countByPackage = packageItems.reduce((acc, item) => {
      acc.set(item.package_id, (acc.get(item.package_id) ?? 0) + 1);
      return acc;
    }, new Map<string, number>());

    return packages.map((pkg) => ({
      ...pkg,
      items_count: countByPackage.get(pkg.id) ?? 0
    }));
  }, [packageItems, packages]);

  const catalogItemById = useMemo(
    () => new Map(catalogItems.map((item) => [item.id, item])),
    [catalogItems]
  );

  const selectedPackageRow = useMemo(
    () => packageRows.find((pkg) => pkg.id === selectedPackageId) ?? null,
    [packageRows, selectedPackageId]
  );

  const selectedPackageItems = useMemo(
    () =>
      packageItems
        .filter((item) => item.package_id === selectedPackageId)
        .map((item) => ({
          ...item,
          catalog: catalogItemById.get(item.catalog_item_id) ?? null
        })),
    [catalogItemById, packageItems, selectedPackageId]
  );

  const packageAutocompleteOptions = useMemo(
    () =>
      packages.map((pkg) => ({
        value: pkg.id,
        label: `${pkg.name}${pkg.code ? ` (${pkg.code})` : ""}`
      })),
    [packages]
  );

  const catalogAutocompleteOptions = useMemo(
    () =>
      catalogItems.map((item) => ({
        value: item.id,
        label: item.name,
        description: item.sku
          ? `${describeCatalogItemKind(item.kind, item.grooming_service_kind)} - ${item.sku}`
          : describeCatalogItemKind(item.kind, item.grooming_service_kind)
      })),
    [catalogItems]
  );

  const activeLoyaltyRuleCount = useMemo(
    () => activeLoyaltyRules(loyaltyRules as LoyaltyRuleOption[]).length,
    [loyaltyRules]
  );

  const loyaltyRule = useMemo(
    () =>
      editingLoyaltyRuleId
        ? loyaltyRules.find((rule) => rule.id === editingLoyaltyRuleId) ?? null
        : null,
    [editingLoyaltyRuleId, loyaltyRules]
  );

  const defaultLoyaltyRule = useMemo(
    () => loyaltyRules.find((rule) => rule.is_default) ?? null,
    [loyaltyRules]
  );

  const loadPackageOptions = useCallback(
    async (term: string) => {
      if (!supabase) return [];
      return searchPackageOptions(supabase, clinicId, term);
    },
    [clinicId, supabase]
  );

  const loadCustomerOptions = useCallback(
    async (term: string) => {
      if (!supabase) return [];
      return searchCustomerOptions(supabase, clinicId, term);
    },
    [clinicId, supabase]
  );

  const loadCatalogItemOptions = useCallback(
    async (term: string) => {
      if (!supabase) return [];
      return searchCatalogItemOptions(supabase, clinicId, term);
    },
    [clinicId, supabase]
  );

  const loadSelectedCustomerLoyalty = useCallback(
    async (customerId: string) => {
      if (!supabase || !customerId) {
        setSelectedCustomerLoyalty(null);
        return;
      }

      setLoadingSelectedCustomerLoyalty(true);
      const { data, error } = await supabase
        .from("loyalty_accounts")
        .select("id, points_balance, lifetime_earned, lifetime_redeemed")
        .eq("clinic_id", clinicId)
        .eq("customer_id", customerId)
        .maybeSingle();

      if (error) {
        setSelectedCustomerLoyalty(null);
        setErrorMessage("Não foi possível carregar o saldo de fidelidade do cliente.");
      } else {
        setSelectedCustomerLoyalty((data ?? null) as LoyaltyAccountPreviewRow | null);
      }

      setLoadingSelectedCustomerLoyalty(false);
    },
    [clinicId, supabase]
  );

  useEffect(() => {
    if (!selectedLoyaltyCustomerId) {
      setSelectedCustomerLoyalty(null);
      setLoadingSelectedCustomerLoyalty(false);
      return;
    }

    void loadSelectedCustomerLoyalty(selectedLoyaltyCustomerId);
  }, [loadSelectedCustomerLoyalty, selectedLoyaltyCustomerId]);

  function handleStartEditCatalogItem(item: CatalogItemRow) {
    if (!canManageCatalog) return;
    setEditingCatalogItemId(item.id);
    setItemName(item.name);
    setItemKind(item.kind);
    setItemGroomingKind(item.grooming_service_kind ?? "bath");
    setItemSku(item.sku ?? "");
    setItemSalePrice(String(toNumber(item.sale_price)));
    setItemTrackStock(Boolean(item.track_stock));
    setItemInitialStock(item.track_stock ? String(toNumber(item.current_stock)) : "");
    setItemUnit(item.unit || "un");
  }

  async function handleCreateCatalogItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!canManageCatalog || !supabase) return;

    const name = itemName.trim();
    if (name.length < 2) {
      setErrorMessage("Informe o nome do item.");
      return;
    }

    const sale = parseDecimal(itemSalePrice) ?? 0;
    const initialStock = parseDecimal(itemInitialStock) ?? 0;
    const shouldTrackStock = isStockTrackedCatalogKind(itemKind) && itemTrackStock;
    if (sale < 0 || initialStock < 0) {
      setErrorMessage("Preço e estoque inicial devem ser positivos.");
      return;
    }

    if (itemKind === "grooming" && !itemGroomingKind) {
      setErrorMessage("Defina se o item de Banho e Tosa serve para banho, tosa ou ambos.");
      return;
    }

    const payload = {
      kind: itemKind,
      grooming_service_kind: itemKind === "grooming" ? itemGroomingKind : null,
      sku: itemSku.trim() || null,
      name,
      sale_price: sale,
      track_stock: shouldTrackStock,
      current_stock: shouldTrackStock ? initialStock : 0,
      unit: itemUnit.trim() || "un"
    };

    let error: { message?: string } | null = null;
    if (editingCatalogItemId) {
      const result = await supabase
        .from("catalog_items")
        .update(payload)
        .eq("clinic_id", clinicId)
        .eq("id", editingCatalogItemId);
      error = result.error;
    } else {
      const result = await supabase.from("catalog_items").insert({
        clinic_id: clinicId,
        created_by: currentUserId,
        ...payload
      });
      error = result.error;
    }

    if (error) {
      setErrorMessage(
        editingCatalogItemId
          ? "Não foi possível atualizar item de catálogo."
          : "Não foi possível criar item de catálogo."
      );
      return;
    }

    const wasEditing = Boolean(editingCatalogItemId);
    resetCatalogForm();
    setSuccessMessage(wasEditing ? "Item atualizado com sucesso." : "Item criado com sucesso.");
    await loadData(true);
  }

  async function toggleCatalogItemStatus(item: CatalogItemRow) {
    if (!canManageCatalog || !supabase) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setProcessingCatalogId(item.id);

    const { error } = await supabase
      .from("catalog_items")
      .update({ is_active: !item.is_active })
      .eq("clinic_id", clinicId)
      .eq("id", item.id);

    setProcessingCatalogId(null);

    if (error) {
      setErrorMessage("Não foi possível atualizar o status do item.");
      return;
    }

    setSuccessMessage(!item.is_active ? "Item reativado." : "Item inativado.");
    await loadData(true);
  }

  async function recalculatePackageTotal(packageId: string) {
    if (!supabase) return { error: "Integração indisponível." };

    const { data, error: packageItemsError } = await supabase
      .from("package_items")
      .select("quantity, unit_price")
      .eq("clinic_id", clinicId)
      .eq("package_id", packageId);

    if (packageItemsError) {
      return { error: "Não foi possível recalcular o total do pacote." };
    }

    const total = (data ?? []).reduce((sum, row) => {
      const typed = row as { quantity: number | string; unit_price: number | string };
      return sum + toNumber(typed.quantity) * toNumber(typed.unit_price);
    }, 0);

    const { error: updatePackageError } = await supabase
      .from("packages")
      .update({ total_price: Number(total.toFixed(2)) })
      .eq("clinic_id", clinicId)
      .eq("id", packageId);

    if (updatePackageError) {
      return { error: "Não foi possível atualizar o total do pacote." };
    }

    return { error: null };
  }

  function handleStartEditPackage(pkg: PackageRow) {
    if (!canManagePackages) return;
    setEditingPackageId(pkg.id);
    setPackageName(pkg.name);
    setPackageCode(pkg.code ?? "");
    setPackageValidityDays(pkg.validity_days ? String(pkg.validity_days) : "");
    setPackageBonus(String(toNumber(pkg.fixed_points_bonus)));
    setSelectedPackageId(pkg.id);
    setSelectedPackageLabel(pkg.code ? `${pkg.name} (${pkg.code})` : pkg.name);
  }

  function focusPackageItems(pkg: PackageRow) {
    setSelectedPackageId(pkg.id);
    setSelectedPackageLabel(pkg.code ? `${pkg.name} (${pkg.code})` : pkg.name);
    resetPackageItemForm(true);
  }

  async function handleCreatePackage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!canManagePackages || !supabase) return;

    const name = packageName.trim();
    if (name.length < 2) {
      setErrorMessage("Informe o nome do pacote.");
      return;
    }

    const validity = packageValidityDays.trim() ? Number(packageValidityDays) : null;
    const bonus = packageBonus.trim() ? Number(packageBonus) : 0;

    if (validity !== null && (!Number.isFinite(validity) || validity <= 0)) {
      setErrorMessage("Validade do pacote inválida.");
      return;
    }

    if (!Number.isFinite(bonus) || bonus < 0) {
      setErrorMessage("Bônus de pontos inválido.");
      return;
    }

    const payload = {
      code: packageCode.trim() || null,
      name,
      validity_days: validity,
      fixed_points_bonus: bonus
    };

    let savedPackageId = editingPackageId;
    let error: { message?: string } | null = null;

    if (editingPackageId) {
      const result = await supabase
        .from("packages")
        .update(payload)
        .eq("clinic_id", clinicId)
        .eq("id", editingPackageId);
      error = result.error;
    } else {
      const result = await supabase
        .from("packages")
        .insert({
          clinic_id: clinicId,
          total_price: 0,
          created_by: currentUserId,
          ...payload
        })
        .select("id")
        .single();
      error = result.error;
      savedPackageId = result.data?.id ?? null;
    }

    if (error) {
      setErrorMessage(
        editingPackageId
          ? "Não foi possível atualizar o pacote."
          : "Não foi possível criar pacote."
      );
      return;
    }

    resetPackageForm();
    if (savedPackageId) {
      setSelectedPackageId(savedPackageId);
    }
    setSelectedPackageLabel(name);
    setSuccessMessage(editingPackageId ? "Pacote atualizado." : "Pacote criado.");
    await loadData(true);
  }

  async function togglePackageStatus(pkg: PackageRow) {
    if (!canManagePackages || !supabase) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setProcessingPackageId(pkg.id);

    const { error } = await supabase
      .from("packages")
      .update({ is_active: !pkg.is_active })
      .eq("clinic_id", clinicId)
      .eq("id", pkg.id);

    setProcessingPackageId(null);

    if (error) {
      setErrorMessage("Não foi possível atualizar o status do pacote.");
      return;
    }

    setSuccessMessage(!pkg.is_active ? "Pacote reativado." : "Pacote inativado.");
    await loadData(true);
  }

  async function handleAddItemToPackage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!canManagePackages || !supabase) return;

    const quantity = parseDecimal(selectedQuantity);
    const unitPrice = parseDecimal(selectedUnitPrice);
    if (!selectedPackageId || !selectedCatalogItemId || quantity === null || unitPrice === null) {
      setErrorMessage("Preencha pacote, item, quantidade e valor.");
      return;
    }
    if (quantity <= 0 || unitPrice < 0) {
      setErrorMessage("Quantidade e valor devem ser positivos.");
      return;
    }

    let error: { message?: string } | null = null;

    if (editingPackageItemId) {
      const result = await supabase
        .from("package_items")
        .update({
          package_id: selectedPackageId,
          catalog_item_id: selectedCatalogItemId,
          quantity,
          unit_price: unitPrice
        })
        .eq("clinic_id", clinicId)
        .eq("id", editingPackageItemId);
      error = result.error;
    } else {
      const result = await supabase.from("package_items").insert({
        clinic_id: clinicId,
        package_id: selectedPackageId,
        catalog_item_id: selectedCatalogItemId,
        quantity,
        unit_price: unitPrice,
        created_by: currentUserId
      });
      error = result.error;
    }

    if (error && !editingPackageItemId && isDuplicateKeyError(error)) {
      const { error: updateItemError } = await supabase
        .from("package_items")
        .update({
          quantity,
          unit_price: unitPrice
        })
        .eq("clinic_id", clinicId)
        .eq("package_id", selectedPackageId)
        .eq("catalog_item_id", selectedCatalogItemId);

      error = updateItemError;
    }

    if (error) {
      setErrorMessage(
        editingPackageItemId
          ? "Não foi possível salvar o item do pacote."
          : "Não foi possível adicionar item ao pacote."
      );
      return;
    }

    const totalResult = await recalculatePackageTotal(selectedPackageId);

    if (totalResult.error) {
      setErrorMessage(totalResult.error);
      await loadData(true);
      return;
    }

    resetPackageItemForm(true);
    setSuccessMessage(editingPackageItemId ? "Item do pacote atualizado." : "Item incluído no pacote.");
    await loadData(true);
  }

  function handleEditPackageItem(item: PackageItemRow) {
    if (!canManagePackages) return;
    const catalogItem = catalogItems.find((candidate) => candidate.id === item.catalog_item_id) ?? null;
    setEditingPackageItemId(item.id);
    setSelectedPackageId(item.package_id);
    if (selectedPackageRow?.id !== item.package_id) {
      const packageRow = packages.find((pkg) => pkg.id === item.package_id) ?? null;
      setSelectedPackageLabel(
        packageRow
          ? packageRow.code
            ? `${packageRow.name} (${packageRow.code})`
            : packageRow.name
          : ""
      );
    }
    setSelectedCatalogItemId(item.catalog_item_id);
    setSelectedCatalogItemLabel(catalogItem?.name ?? "");
    setSelectedQuantity(String(toNumber(item.quantity)));
    setSelectedUnitPrice(String(toNumber(item.unit_price)));
  }

  async function handleRemovePackageItem(item: PackageItemRow) {
    if (!canManagePackages || !supabase) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    const { error } = await supabase
      .from("package_items")
      .delete()
      .eq("clinic_id", clinicId)
      .eq("id", item.id);

    if (error) {
      setErrorMessage("Não foi possível remover o item do pacote.");
      return;
    }

    const totalResult = await recalculatePackageTotal(item.package_id);
    if (totalResult.error) {
      setErrorMessage(totalResult.error);
      await loadData(true);
      return;
    }

    if (editingPackageItemId === item.id) {
      resetPackageItemForm(true);
    }

    setSuccessMessage("Item removido do pacote.");
    await loadData(true);
  }

  function handleEditLoyaltyRule(rule: LoyaltyRuleRow) {
    if (!canManageLoyalty) return;
    setEditingLoyaltyRuleId(rule.id);
    setRuleName(rule.name);
    setRulePointsFactor(String(toNumber(rule.points_factor)));
    setRulePackageMultiplier(String(toNumber(rule.package_multiplier)));
    setRuleRedeemPercentCap(String(toNumber(rule.redeem_percent_cap)));
    setRuleRedeemValuePerPoint(String(toNumber(rule.redeem_value_per_point)));
    setRuleExpirationDays(String(rule.expiration_days));
    setRuleIsActive(Boolean(rule.is_active));
    setRuleIsDefault(Boolean(rule.is_default));
  }

  async function handleToggleLoyaltyRuleStatus(rule: LoyaltyRuleRow) {
    if (!canManageLoyalty || !supabase) return;

    if (rule.is_default && rule.is_active) {
      setErrorMessage("Defina outra regra padrão antes de inativar a regra padrão atual.");
      setSuccessMessage(null);
      return;
    }

    setProcessingLoyaltyRuleId(rule.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { error } = await supabase
      .from("loyalty_rules")
      .update({ is_active: !rule.is_active })
      .eq("clinic_id", clinicId)
      .eq("id", rule.id);

    setProcessingLoyaltyRuleId(null);

    if (error) {
      setErrorMessage("Não foi possível atualizar o status da regra de fidelidade.");
      return;
    }

    if (editingLoyaltyRuleId === rule.id && rule.is_active) {
      resetLoyaltyRuleForm();
    }

    setSuccessMessage(!rule.is_active ? "Regra reativada." : "Regra inativada.");
    await loadData(true);
  }

  async function handleMarkDefaultLoyaltyRule(ruleId: string) {
    if (!canManageLoyalty || !supabase) return;

    setProcessingLoyaltyRuleId(ruleId);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { error } = await supabase.rpc("set_default_loyalty_rule", {
      p_rule_id: ruleId
    });

    setProcessingLoyaltyRuleId(null);

    if (error) {
      setErrorMessage(error.message || "Não foi possível definir a regra padrão.");
      return;
    }

    setSuccessMessage("Regra padrão atualizada.");
    await loadData(true);
  }

  async function handleSubmitLoyaltyRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!canManageLoyalty || !supabase) return;

    const name = ruleName.trim();
    const pointsFactor = parseDecimal(rulePointsFactor);
    const packageMultiplier = parseDecimal(rulePackageMultiplier);
    const redeemPercentCap = parseDecimal(ruleRedeemPercentCap);
    const redeemValuePerPoint = parseDecimal(ruleRedeemValuePerPoint);
    const expirationDays = parseInteger(ruleExpirationDays);
    const editingRule = editingLoyaltyRuleId
      ? loyaltyRules.find((rule) => rule.id === editingLoyaltyRuleId) ?? null
      : null;
    const hasOtherDefaultRule = loyaltyRules.some(
      (rule) => rule.id !== editingLoyaltyRuleId && rule.is_default && rule.is_active
    );

    if (name.length < 3) {
      setErrorMessage("Informe um nome claro para a regra de fidelidade.");
      return;
    }

    if (pointsFactor === null || pointsFactor < 0) {
      setErrorMessage("Fator de pontos inválido.");
      return;
    }

    if (packageMultiplier === null || packageMultiplier < 0) {
      setErrorMessage("Multiplicador para pacotes inválido.");
      return;
    }

    if (redeemPercentCap === null || redeemPercentCap < 0 || redeemPercentCap > 100) {
      setErrorMessage("Limite de resgate inválido.");
      return;
    }

    if (redeemValuePerPoint === null || redeemValuePerPoint <= 0) {
      setErrorMessage("Desconto por ponto inválido.");
      return;
    }

    if (expirationDays === null || expirationDays <= 0) {
      setErrorMessage("Expiração em dias inválida.");
      return;
    }

    if (ruleIsDefault && !ruleIsActive) {
      setErrorMessage("A regra padrão precisa ficar ativa.");
      return;
    }

    if (editingRule?.is_default && !ruleIsDefault && !hasOtherDefaultRule) {
      setErrorMessage("Defina outra regra padrão antes de remover a atual.");
      return;
    }

    const payload = {
      name,
      points_factor: pointsFactor,
      package_multiplier: packageMultiplier,
      redeem_percent_cap: redeemPercentCap,
      redeem_value_per_point: redeemValuePerPoint,
      expiration_days: expirationDays,
      is_active: ruleIsActive,
      is_default: false
    };

    let savedRuleId = editingLoyaltyRuleId;
    if (editingLoyaltyRuleId) {
      const { error } = await supabase
        .from("loyalty_rules")
        .update(payload)
        .eq("clinic_id", clinicId)
        .eq("id", editingLoyaltyRuleId);

      if (error) {
        setErrorMessage("Não foi possível salvar a regra de fidelidade.");
        return;
      }
    } else {
      const { data, error } = await supabase
        .from("loyalty_rules")
        .insert({
          ...payload,
          clinic_id: clinicId,
          created_by: currentUserId
        })
        .select("id")
        .single();

      if (error || !data?.id) {
        setErrorMessage("Não foi possível criar a regra de fidelidade.");
        return;
      }

      savedRuleId = data.id;
    }

    const shouldSetDefault =
      Boolean(savedRuleId) && ruleIsActive && (ruleIsDefault || (!defaultLoyaltyRule && !editingRule));

    if (shouldSetDefault) {
      const { error } = await supabase.rpc("set_default_loyalty_rule", {
        p_rule_id: savedRuleId
      });

      if (error) {
        setErrorMessage(error.message || "A regra foi salva, mas não foi possível definir o padrão.");
        return;
      }
    }

    resetLoyaltyRuleForm();
    setSuccessMessage(
      editingLoyaltyRuleId ? "Regra de fidelidade atualizada." : "Regra de fidelidade criada."
    );
    await loadData(true);
  }


  async function handleCreateReward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!canManageLoyalty || !supabase) return;

    const name = rewardName.trim();
    const pointsCost = Number(rewardPointsCost);
    const discountValue = parseDecimal(rewardDiscountValue) ?? 0;

    if (name.length < 2) {
      setErrorMessage("Informe o nome da recompensa.");
      return;
    }

    if (!Number.isFinite(pointsCost) || pointsCost <= 0) {
      setErrorMessage("Custo em pontos inválido.");
      return;
    }

    if (discountValue < 0) {
      setErrorMessage("Valor de desconto inválido.");
      return;
    }

    const { error } = await supabase.from("loyalty_rewards").insert({
      clinic_id: clinicId,
      name,
      reward_type: rewardType,
      points_cost: pointsCost,
      discount_value: discountValue,
      created_by: currentUserId
    });

    if (error) {
      setErrorMessage("Não foi possível criar recompensa.");
      return;
    }

    setRewardName("");
    setRewardPointsCost("");
    setRewardDiscountValue("");
    setSuccessMessage("Recompensa criada.");
    await loadData(true);
  }

  async function toggleRewardStatus(reward: LoyaltyRewardRow) {
    if (!canManageLoyalty || !supabase) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setProcessingRewardId(reward.id);

    const { error } = await supabase
      .from("loyalty_rewards")
      .update({ is_active: !reward.is_active })
      .eq("clinic_id", clinicId)
      .eq("id", reward.id);

    setProcessingRewardId(null);

    if (error) {
      setErrorMessage("Não foi possível atualizar o status da recompensa.");
      return;
    }

    setSuccessMessage(!reward.is_active ? "Recompensa reativada." : "Recompensa inativada.");
    await loadData(true);
  }

  async function handleManualLoyaltyCredit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!canAdjustLoyalty || !supabase) return;

    if (!selectedLoyaltyCustomerId) {
      setErrorMessage("Selecione o cliente que vai receber os pontos.");
      return;
    }

    const points = parseInteger(manualPointsAmount);
    if (points === null || points <= 0) {
      setErrorMessage("Informe uma quantidade inteira de pontos maior que zero.");
      return;
    }

    setApplyingManualPoints(true);
    const { error } = await supabase.rpc("adjust_loyalty_points", {
      p_customer_id: selectedLoyaltyCustomerId,
      p_points: points,
      p_reason: manualPointsReason.trim() || null
    });

    setApplyingManualPoints(false);

    if (error) {
      setErrorMessage("Não foi possível adicionar pontos manualmente.");
      return;
    }

    setManualPointsAmount("");
    setManualPointsReason("");
    setSuccessMessage(`Crédito manual de ${points} ponto(s) aplicado para ${selectedLoyaltyCustomerLabel || "o cliente selecionado"}.`);
    await loadSelectedCustomerLoyalty(selectedLoyaltyCustomerId);
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Cadastros", "Produtos e Serviços"]}
        title="Produtos e Serviços"
        description={`Gestão de catálogo, pacotes e fidelidade da ${clinicName}.`}
        actions={
          <Button type="button" variant="secondary" onClick={() => void loadData(true)} disabled={loading || refreshing}>
            <RefreshCw size={15} className={refreshing ? styles.spin : undefined} /> Atualizar
          </Button>
        }
      />

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      {successMessage ? <p className={styles.success}>{successMessage}</p> : null}

      <Tabs
        value={tab}
        onChange={(value) => setTab(value as TabKey)}
        options={[
          { value: "catalogo", label: "Catálogo" },
          { value: "pacotes", label: "Pacotes" },
          { value: "fidelidade", label: "Fidelidade" }
        ]}
      />

      {tab === "catalogo" ? (
        <CollapsibleCardSection
            title={editingCatalogItemId ? "Editar item de catálogo" : "Catálogo"}
            description={
              editingCatalogItemId
                ? "Atualize produto/serviço selecionado."
                : "Cadastro de produtos e serviços."
            }
            storageKey="catalogo.base"
        >
            <form className={styles.formGrid} onSubmit={handleCreateCatalogItem}>
              <Select
                id="item-kind"
                label="Tipo"
                helpText="Produto controla venda e estoque. Serviço é apenas item de cobrança."
                value={itemKind}
                onChange={(e) => {
                  const nextKind = e.target.value as CatalogKind;
                  setItemKind(nextKind);
                  if (!isStockTrackedCatalogKind(nextKind)) {
                    setItemTrackStock(false);
                    setItemInitialStock("");
                  }
                }}
                options={[
                  { value: "product", label: "Produto" },
                  { value: "grooming", label: "Banho e Tosa" },
                  { value: "service", label: "Serviço" }
                ]}
              />
              {itemKind === "grooming" ? (
                <Select
                  id="item-grooming-kind"
                  label="Modalidade do Banho e Tosa"
                  helpText="Define onde esse item aparece: campo de banho, campo de tosa ou ambos."
                  value={itemGroomingKind}
                  onChange={(e) => setItemGroomingKind(e.target.value as GroomingCatalogKind)}
                  options={[
                    { value: "bath", label: "Banho" },
                    { value: "trim", label: "Tosa" },
                    { value: "bath_trim", label: "Banho e Tosa" }
                  ]}
                />
              ) : null}
              <Input
                id="item-name"
                label="Nome"
                helpText="Nome comercial que aparecerá em orçamentos e buscas."
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                required
              />
              <Input
                id="item-sku"
                label="SKU"
                helpText="Código interno opcional para controle rápido de catálogo/estoque."
                value={itemSku}
                onChange={(e) => setItemSku(e.target.value)}
              />
              <Input
                id="item-sale"
                label="Preço de venda (R$)"
                helpText="Valor final cobrado do cliente por unidade."
                value={itemSalePrice}
                onChange={(e) => setItemSalePrice(e.target.value)}
              />
              <Input
                id="item-unit"
                label="Unidade"
                helpText="Ex.: un, dose, caixa, sessão."
                value={itemUnit}
                onChange={(e) => setItemUnit(e.target.value)}
              />
              <Input
                id="item-stock"
                label={editingCatalogItemId ? "Estoque atual" : "Estoque inicial"}
                helpText={
                  editingCatalogItemId
                    ? "Quantidade atual disponível (apenas para produto com estoque controlado)."
                    : "Quantidade disponível no momento do cadastro (apenas para produto com estoque controlado)."
                }
                value={itemInitialStock}
                onChange={(e) => setItemInitialStock(e.target.value)}
                disabled={!isStockTrackedCatalogKind(itemKind) || !itemTrackStock}
              />
              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={itemTrackStock}
                  onChange={(e) => setItemTrackStock(e.target.checked)}
                  disabled={!isStockTrackedCatalogKind(itemKind)}
                />
                Controlar estoque
              </label>
              <div className={styles.formActions}>
                <Button type="submit" disabled={!canManageCatalog}>
                  {editingCatalogItemId ? "Salvar alterações" : "Criar item"}
                </Button>
                {editingCatalogItemId ? (
                  <Button type="button" variant="secondary" onClick={resetCatalogForm}>
                    Cancelar edição
                  </Button>
                ) : null}
              </div>
            </form>
            <DataTable
              data={catalogItems}
              totalLabel={`${catalogItems.length} item(ns)`}
              emptyMessage={loading ? "Carregando..." : "Nenhum item."}
              columns={[
                {
                  key: "name",
                  header: "Item",
                  render: (row) => `${row.name}${row.sku ? ` (${row.sku})` : ""}`
                },
                {
                  key: "kind",
                  header: "Tipo",
                  render: (row) => (
                    <div className={styles.kindCell}>
                      <Badge variant={catalogKindBadgeVariant(row.kind)}>
                        {row.kind === "grooming" ? "Banho e Tosa" : kindLabel(row.kind)}
                      </Badge>
                      {row.grooming_service_kind ? (
                        <span className={styles.kindDetail}>
                          {groomingCatalogKindLabel(row.grooming_service_kind)}
                        </span>
                      ) : null}
                    </div>
                  )
                },
                {
                  key: "sale_price",
                  header: "Venda",
                  render: (row) => formatCurrency(toNumber(row.sale_price))
                },
                {
                  key: "current_stock",
                  header: "Estoque",
                  render: (row) =>
                    row.track_stock ? `${toNumber(row.current_stock)} ${row.unit}` : "Não controlado"
                },
                {
                  key: "is_active",
                  header: "Status",
                  render: (row) => (
                    <Badge variant={row.is_active ? "green" : "red"}>
                      {row.is_active ? "Ativo" : "Inativo"}
                    </Badge>
                  )
                },
                {
                  key: "id",
                  header: "Ações",
                  render: (row) => (
                    <div className={styles.formActions}>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => handleStartEditCatalogItem(row)}
                        disabled={!canManageCatalog || processingCatalogId === row.id}
                      >
                        Editar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={row.is_active ? "danger" : "secondary"}
                        onClick={() => void toggleCatalogItemStatus(row)}
                        disabled={!canManageCatalog || processingCatalogId === row.id}
                      >
                        {row.is_active ? "Inativar" : "Reativar"}
                      </Button>
                    </div>
                  )
                }
              ]}
            />
        </CollapsibleCardSection>
      ) : null}

      {tab === "pacotes" ? (
        <CollapsibleCardSection
          title="Pacotes"
          description="Composição comercial de pacotes."
          storageKey="catalogo.pacotes"
        >
            <form className={styles.formGrid} onSubmit={handleCreatePackage}>
              <Input id="package-name" label="Nome do pacote" helpText="Nome que identifica o combo para venda e gestão interna." value={packageName} onChange={(e) => setPackageName(e.target.value)} required />
              <Input id="package-code" label="Código" helpText="Código opcional único para busca e integração." value={packageCode} onChange={(e) => setPackageCode(e.target.value)} />
              <Input id="package-validity" label="Validade (dias)" helpText="Prazo de uso após a contratação do pacote. Deixe vazio para sem vencimento." value={packageValidityDays} onChange={(e) => setPackageValidityDays(e.target.value)} />
              <Input id="package-bonus" label="Bônus de pontos" helpText="Pontos extras de fidelidade concedidos ao vender o pacote." value={packageBonus} onChange={(e) => setPackageBonus(e.target.value)} />
              <div className={styles.formActions}>
                <Button type="submit" disabled={!canManagePackages}>
                  {editingPackageId ? "Salvar pacote" : "Criar pacote"}
                </Button>
                {editingPackageId ? (
                  <Button type="button" variant="secondary" onClick={resetPackageForm}>
                    Cancelar edição
                  </Button>
                ) : null}
              </div>
            </form>
            <form className={styles.formGrid} onSubmit={handleAddItemToPackage}>
              <AutocompleteSelect id="package-item-package" label="Pacote" helpText="Pacote que receberá o item selecionado abaixo." value={selectedPackageId} selectedLabel={selectedPackageLabel} onSelectedLabelChange={setSelectedPackageLabel} onChange={setSelectedPackageId} options={packageAutocompleteOptions} onSearch={loadPackageOptions} placeholder="Digite o nome do pacote" required />
              <AutocompleteSelect id="package-item-catalog" label="Item de catálogo" helpText="Produto, item clínico ou item de Banho e Tosa que compõe este pacote." value={selectedCatalogItemId} selectedLabel={selectedCatalogItemLabel} onSelectedLabelChange={setSelectedCatalogItemLabel} onChange={setSelectedCatalogItemId} options={catalogAutocompleteOptions} onSearch={loadCatalogItemOptions} placeholder="Digite o item do catálogo" required />
              <Input id="package-item-quantity" label="Quantidade" helpText="Quantidade incluída deste item dentro do pacote." value={selectedQuantity} onChange={(e) => setSelectedQuantity(e.target.value)} />
              <Input id="package-item-unit-price" label="Preço unitário (R$)" helpText="Preço unitário aplicado no cálculo do total do pacote." value={selectedUnitPrice} onChange={(e) => setSelectedUnitPrice(e.target.value)} />
              <div className={styles.formActions}>
                <Button type="submit" disabled={!canManagePackages}>
                  {editingPackageItemId ? "Salvar item" : "Adicionar item"}
                </Button>
                {editingPackageItemId ? (
                  <Button type="button" variant="secondary" onClick={() => resetPackageItemForm(true)}>
                    Cancelar edição
                  </Button>
                ) : null}
              </div>
            </form>
            <DataTable data={packageRows} totalLabel={`${packageRows.length} pacote(s)`} emptyMessage={loading ? "Carregando..." : "Nenhum pacote."} columns={[
              { key: "name", header: "Pacote", render: (row) => `${row.name}${row.code ? ` (${row.code})` : ""}` },
              { key: "items_count", header: "Itens" },
              { key: "fixed_points_bonus", header: "Bônus", render: (row) => String(row.fixed_points_bonus ?? 0) },
              { key: "total_price", header: "Total", render: (row) => formatCurrency(toNumber(row.total_price)) },
              { key: "is_active", header: "Status", render: (row) => <Badge variant={row.is_active ? "green" : "red"}>{row.is_active ? "Ativo" : "Inativo"}</Badge> },
              {
                key: "id",
                header: "Ações",
                render: (row) => (
                  <div className={styles.formActions}>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => handleStartEditPackage(row)}
                      disabled={!canManagePackages}
                    >
                      Editar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => focusPackageItems(row)}
                      disabled={!canManagePackages}
                    >
                      Itens
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={row.is_active ? "danger" : "secondary"}
                      onClick={() => void togglePackageStatus(row)}
                      disabled={!canManagePackages || processingPackageId === row.id}
                    >
                      {row.is_active ? "Inativar" : "Reativar"}
                    </Button>
                  </div>
                )
              }
            ]} />
            {selectedPackageRow ? (
              <DataTable
                data={selectedPackageItems}
                totalLabel={`${selectedPackageItems.length} item(ns) em ${selectedPackageRow.name}`}
                emptyMessage="Nenhum item neste pacote."
                columns={[
                  {
                    key: "catalog_item_id",
                    header: "Item",
                    render: (row) =>
                      row.catalog
                        ? `${row.catalog.name}${row.catalog.sku ? ` (${row.catalog.sku})` : ""}`
                        : row.catalog_item_id
                  },
                  {
                    key: "quantity",
                    header: "Quantidade",
                    render: (row) => String(toNumber(row.quantity))
                  },
                  {
                    key: "unit_price",
                    header: "Unitário",
                    render: (row) => formatCurrency(toNumber(row.unit_price))
                  },
                  {
                    key: "id",
                    header: "Subtotal",
                    render: (row) =>
                      formatCurrency(toNumber(row.quantity) * toNumber(row.unit_price))
                  },
                  {
                    key: "id",
                    header: "Ações",
                    render: (row) => (
                      <div className={styles.formActions}>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => handleEditPackageItem(row)}
                          disabled={!canManagePackages}
                        >
                          Editar item
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          onClick={() => void handleRemovePackageItem(row)}
                          disabled={!canManagePackages}
                        >
                          Remover
                        </Button>
                      </div>
                    )
                  }
                ]}
              />
            ) : null}
        </CollapsibleCardSection>
      ) : null}

      {tab === "fidelidade" ? (
        <CollapsibleCardSection
          title="Fidelidade"
          description="Configuração de regra, recompensas e créditos manuais."
          storageKey="catalogo.fidelidade"
        >
          <section className={styles.sectionBlock}>
            <div className={styles.sectionHeader}>
              <div>
                <h3 className={styles.sectionTitle}>Regras de acumulação e resgate</h3>
                <p className={styles.sectionDescription}>
                  Cadastre várias regras, mantenha uma como padrão da clínica e vincule regras
                  específicas apenas aos clientes que precisarem de um tratamento diferente.
                </p>
              </div>
              <Badge variant="blue">{activeLoyaltyRuleCount} ativa(s)</Badge>
            </div>
            <p className={styles.infoCallout}>
              A regra padrão entra automaticamente para todo cliente sem regra própria. Se um
              cliente tiver uma regra vinculada, essa regra passa a valer para acúmulo, resgate e
              expiração dos pontos dele.
            </p>
            <div className={styles.summaryGrid}>
              <article className={styles.summaryCard}>
                <p className={styles.summaryLabel}>Regras cadastradas</p>
                <p className={styles.summaryValue}>{loyaltyRules.length}</p>
              </article>
              <article className={styles.summaryCard}>
                <p className={styles.summaryLabel}>Regras ativas</p>
                <p className={styles.summaryValue}>{activeLoyaltyRuleCount}</p>
              </article>
              <article className={styles.summaryCard}>
                <p className={styles.summaryLabel}>Regra padrão</p>
                <p className={styles.summaryValue}>{defaultLoyaltyRule?.name ?? "Não definida"}</p>
              </article>
            </div>
            <DataTable
              data={loyaltyRules}
              totalLabel={`${loyaltyRules.length} regra(s)`}
              emptyMessage={loading ? "Carregando..." : "Nenhuma regra cadastrada."}
              columns={[
                {
                  key: "name",
                  header: "Regra",
                  render: (row) => (
                    <div className={styles.kindCell}>
                      <strong>{row.name}</strong>
                      <span className={styles.kindDetail}>
                        {toNumber(row.points_factor)} pt/R$ 1,00 | {formatCurrency(toNumber(row.redeem_value_per_point))} por ponto
                      </span>
                    </div>
                  )
                },
                {
                  key: "redeem_percent_cap",
                  header: "Resgate",
                  render: (row) => `${toNumber(row.redeem_percent_cap)}% max.`
                },
                {
                  key: "expiration_days",
                  header: "Expiração",
                  render: (row) => `${row.expiration_days} dia(s)`
                },
                {
                  key: "is_active",
                  header: "Status",
                  render: (row) => (
                    <div className={styles.kindCell}>
                      <Badge variant={row.is_active ? "green" : "red"}>
                        {row.is_active ? "Ativa" : "Inativa"}
                      </Badge>
                      {row.is_default ? <Badge variant="blue">Padrão</Badge> : null}
                    </div>
                  )
                },
                {
                  key: "id",
                  header: "Ações",
                  render: (row) => (
                    <div className={styles.formActions}>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => handleEditLoyaltyRule(row)}
                        disabled={!canManageLoyalty}
                      >
                        Editar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleMarkDefaultLoyaltyRule(row.id)}
                        disabled={!canManageLoyalty || row.is_default || !row.is_active || processingLoyaltyRuleId === row.id}
                      >
                        Padrão
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={row.is_active ? "danger" : "secondary"}
                        onClick={() => void handleToggleLoyaltyRuleStatus(row)}
                        disabled={!canManageLoyalty || processingLoyaltyRuleId === row.id}
                      >
                        {row.is_active ? "Inativar" : "Reativar"}
                      </Button>
                    </div>
                  )
                }
              ]}
            />
            <div className={styles.sectionHeader}>
              <div>
                <h3 className={styles.sectionTitle}>
                  {editingLoyaltyRuleId ? "Editar regra" : "Nova regra"}
                </h3>
                <p className={styles.sectionDescription}>
                  Use a regra padrão como política base da clínica e crie regras extras apenas para exceções comerciais.
                </p>
              </div>
            </div>
            <form className={styles.formGrid} onSubmit={handleSubmitLoyaltyRule}>
              <HelpField
                id="rule-name"
                label="Nome da regra"
                helpText="Nome interno para diferenciar a regra padrão de campanhas, contratos especiais ou clientes VIP."
              >
                <Input
                  id="rule-name"
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="Ex.: Padrão, VIP grooming, Parceiros"
                />
              </HelpField>
              <HelpField
                id="rule-points-factor"
                label="Fator de pontos"
                helpText="Quantos pontos o cliente ganha por R$ 1,00 em itens comuns. Ex.: 1 = 1 ponto por real."
              >
                <Input
                  id="rule-points-factor"
                  value={rulePointsFactor}
                  onChange={(e) => setRulePointsFactor(e.target.value)}
                />
              </HelpField>
              <HelpField
                id="rule-package-multiplier"
                label="Multiplicador para pacotes"
                helpText="Bônus de acumulação para vendas em pacote. Ex.: 1,2 gera 20% mais pontos no pacote."
              >
                <Input
                  id="rule-package-multiplier"
                  value={rulePackageMultiplier}
                  onChange={(e) => setRulePackageMultiplier(e.target.value)}
                />
              </HelpField>
              <HelpField
                id="rule-redeem-cap"
                label="Limite de resgate (%)"
                helpText="Percentual máximo do valor do orçamento que pode ser abatido com pontos."
              >
                <Input
                  id="rule-redeem-cap"
                  value={ruleRedeemPercentCap}
                  onChange={(e) => setRuleRedeemPercentCap(e.target.value)}
                />
              </HelpField>
              <HelpField
                id="rule-value-per-point"
                label="Desconto por ponto (R$)"
                helpText="Quanto de desconto cada ponto gera no resgate. Ex.: 0,01 significa que 100 pontos descontam R$ 1,00."
              >
                <Input
                  id="rule-value-per-point"
                  value={ruleRedeemValuePerPoint}
                  onChange={(e) => setRuleRedeemValuePerPoint(e.target.value)}
                />
              </HelpField>
              <HelpField
                id="rule-expiration-days"
                label="Expiração (dias)"
                helpText="Quantidade de dias para os pontos vencerem depois do crédito."
              >
                <Input
                  id="rule-expiration-days"
                  value={ruleExpirationDays}
                  onChange={(e) => setRuleExpirationDays(e.target.value)}
                />
              </HelpField>
              <div className={styles.helpField}>
                <div className={styles.helpLabelRow}>
                  <span className={styles.helpLabel}>Estado da regra</span>
                </div>
                <label className={styles.checkboxRow}>
                  <input
                    id="rule-is-active"
                    type="checkbox"
                    checked={ruleIsActive}
                    onChange={(e) => setRuleIsActive(e.target.checked)}
                  />
                  Regra ativa
                </label>
                <label className={styles.checkboxRow}>
                  <input
                    id="rule-is-default"
                    type="checkbox"
                    checked={ruleIsDefault}
                    onChange={(e) => setRuleIsDefault(e.target.checked)}
                  />
                  Definir como regra padrão
                </label>
              </div>
              <div className={styles.formActions}>
                <Button type="submit" disabled={!canManageLoyalty}>
                  {editingLoyaltyRuleId ? "Salvar regra" : "Criar regra"}
                </Button>
                {(editingLoyaltyRuleId || ruleName) ? (
                  <Button type="button" variant="secondary" onClick={resetLoyaltyRuleForm}>
                    Cancelar
                  </Button>
                ) : null}
              </div>
            </form>
          </section>

          <section className={styles.sectionBlock}>
            <div className={styles.sectionHeader}>
              <div>
                <h3 className={styles.sectionTitle}>Recompensas</h3>
                <p className={styles.sectionDescription}>
                  Cadastre benefícios que a equipe poderá usar como referência para resgates e campanhas.
                </p>
              </div>
            </div>
            <form className={styles.formGrid} onSubmit={handleCreateReward}>
              <HelpField
                id="reward-name"
                label="Nome da recompensa"
                helpText="Nome interno para a equipe identificar o benefício na hora do resgate."
              >
                <Input
                  id="reward-name"
                  value={rewardName}
                  onChange={(e) => setRewardName(e.target.value)}
                  required
                />
              </HelpField>
              <HelpField
                id="reward-type"
                label="Tipo"
                helpText="Desconto: abate valor em dinheiro. Serviço: libera um serviço. Voucher: cria crédito/benefício específico."
              >
                <Select
                  id="reward-type"
                  value={rewardType}
                  onChange={(e) => setRewardType(e.target.value as RewardType)}
                  options={[
                    { value: "discount", label: "Desconto" },
                    { value: "service", label: "Serviço" },
                    { value: "voucher", label: "Voucher" }
                  ]}
                />
              </HelpField>
              <HelpField
                id="reward-points"
                label="Pontos"
                helpText="Quantidade de pontos necessária para resgatar esta recompensa."
              >
                <Input
                  id="reward-points"
                  value={rewardPointsCost}
                  onChange={(e) => setRewardPointsCost(e.target.value)}
                  required
                />
              </HelpField>
              <HelpField
                id="reward-discount-value"
                label="Valor de desconto (R$)"
                helpText="Use para tipo Desconto. Para Serviço ou Voucher, pode deixar 0."
              >
                <Input
                  id="reward-discount-value"
                  value={rewardDiscountValue}
                  onChange={(e) => setRewardDiscountValue(e.target.value)}
                />
              </HelpField>
              <div className={styles.formActions}>
                <Button type="submit" disabled={!canManageLoyalty}>Criar recompensa</Button>
              </div>
            </form>
            <DataTable data={loyaltyRewards} totalLabel={`${loyaltyRewards.length} recompensa(s)`} emptyMessage={loading ? "Carregando..." : "Nenhuma recompensa."} columns={[
              { key: "name", header: "Recompensa" },
              { key: "reward_type", header: "Tipo", render: (row) => rewardTypeLabel(row.reward_type) },
              { key: "points_cost", header: "Pontos" },
              { key: "discount_value", header: "Valor", render: (row) => formatCurrency(toNumber(row.discount_value)) },
              { key: "is_active", header: "Status", render: (row) => <Badge variant={row.is_active ? "green" : "red"}>{row.is_active ? "Ativo" : "Inativo"}</Badge> },
              {
                key: "id",
                header: "Ações",
                render: (row) => (
                  <Button
                    type="button"
                    size="sm"
                    variant={row.is_active ? "danger" : "secondary"}
                    onClick={() => void toggleRewardStatus(row)}
                    disabled={!canManageLoyalty || processingRewardId === row.id}
                  >
                    {row.is_active ? "Inativar" : "Reativar"}
                  </Button>
                )
              }
            ]} />
          </section>
          {canAdjustLoyalty ? (
            <section className={styles.sectionBlock}>
              <div className={styles.sectionHeader}>
                <div>
                  <h3 className={styles.sectionTitle}>Crédito manual de pontos</h3>
                  <p className={styles.sectionDescription}>
                    Use quando a clínica quiser bonificar um cliente manualmente. A ação fica registrada na auditoria.
                  </p>
                </div>
                <Badge variant="blue">Apenas ADMIN</Badge>
              </div>
              <p className={styles.infoCallout}>
                Se o cliente ainda não tiver conta de fidelidade, ela será criada automaticamente no primeiro crédito manual.
              </p>
              <form className={styles.formGrid} onSubmit={handleManualLoyaltyCredit}>
                <AutocompleteSelect
                  id="loyalty-customer"
                  label="Cliente"
                  helpText="Selecione o cliente que vai receber os pontos."
                  value={selectedLoyaltyCustomerId}
                  selectedLabel={selectedLoyaltyCustomerLabel}
                  onSelectedLabelChange={setSelectedLoyaltyCustomerLabel}
                  onChange={setSelectedLoyaltyCustomerId}
                  onSearch={loadCustomerOptions}
                  placeholder="Digite para buscar cliente"
                  required
                />
                <Input
                  id="manual-points-amount"
                  label="Pontos a adicionar"
                  helpText="Use apenas números inteiros. Ex.: 50."
                  type="number"
                  min={1}
                  step={1}
                  value={manualPointsAmount}
                  onChange={(e) => setManualPointsAmount(e.target.value)}
                  placeholder="Ex.: 50"
                  required
                />
                <div className={styles.formGridSpanTwo}>
                  <Textarea
                    id="manual-points-reason"
                    label="Motivo"
                    helpText="Opcional, mas recomendado para explicar o bônus concedido."
                    value={manualPointsReason}
                    onChange={(e) => setManualPointsReason(e.target.value)}
                    placeholder="Ex.: bônus por recorrência, ajuste de campanha, atendimento excepcional."
                    rows={3}
                  />
                </div>
                <div className={styles.formGridSpanTwo}>
                  <div className={styles.summaryGrid}>
                    <article className={styles.summaryCard}>
                      <span className={styles.summaryLabel}>Saldo atual</span>
                      <strong className={styles.summaryValue}>
                        {selectedLoyaltyCustomerId
                          ? loadingSelectedCustomerLoyalty
                            ? "Carregando..."
                            : toNumber(selectedCustomerLoyalty?.points_balance)
                          : "-"}
                      </strong>
                    </article>
                    <article className={styles.summaryCard}>
                      <span className={styles.summaryLabel}>Total acumulado</span>
                      <strong className={styles.summaryValue}>
                        {selectedLoyaltyCustomerId
                          ? loadingSelectedCustomerLoyalty
                            ? "Carregando..."
                            : toNumber(selectedCustomerLoyalty?.lifetime_earned)
                          : "-"}
                      </strong>
                    </article>
                    <article className={styles.summaryCard}>
                      <span className={styles.summaryLabel}>Total resgatado</span>
                      <strong className={styles.summaryValue}>
                        {selectedLoyaltyCustomerId
                          ? loadingSelectedCustomerLoyalty
                            ? "Carregando..."
                            : toNumber(selectedCustomerLoyalty?.lifetime_redeemed)
                          : "-"}
                      </strong>
                    </article>
                  </div>
                  {selectedLoyaltyCustomerId && !loadingSelectedCustomerLoyalty && !selectedCustomerLoyalty ? (
                    <p className={styles.summaryHint}>
                      Este cliente ainda não possui lançamentos. O saldo começará em zero.
                    </p>
                  ) : null}
                </div>
                <div className={styles.formActions}>
                  <Button
                    type="submit"
                    disabled={!canAdjustLoyalty || !selectedLoyaltyCustomerId || applyingManualPoints}
                  >
                    {applyingManualPoints ? "Aplicando..." : "Adicionar pontos"}
                  </Button>
                </div>
              </form>
            </section>
          ) : null}
        </CollapsibleCardSection>
      ) : null}
    </div>
  );
}
