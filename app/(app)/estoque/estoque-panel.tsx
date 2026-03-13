"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Boxes, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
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
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./estoque.module.css";

type StockMovementType = "in" | "out" | "adjustment_plus" | "adjustment_minus";
type SupabaseRelation<T> = T | T[] | null;

interface CatalogItemRow {
  id: string;
  name: string;
  kind: "product" | "service";
  sku: string | null;
  current_stock: number | string;
  track_stock: boolean;
  unit: string;
  is_active: boolean;
}

interface MovementRelation {
  name: string | null;
  kind: string | null;
  unit: string | null;
}

interface StockMovementRow {
  id: string;
  movement_type: StockMovementType;
  quantity: number | string;
  unit_cost: number | string | null;
  reason: string | null;
  reference_type: string | null;
  created_at: string;
  catalog_items: SupabaseRelation<MovementRelation>;
}

interface EstoquePanelProps {
  clinicId: string;
  clinicName: string;
  currentUserId: string;
  canManageStock: boolean;
  initialData: {
    items: CatalogItemRow[];
    movements: StockMovementRow[];
    errorMessage: string | null;
  };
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

function movementLabel(value: StockMovementType) {
  if (value === "in") return "Entrada";
  if (value === "out") return "Saída";
  if (value === "adjustment_plus") return "Ajuste +";
  return "Ajuste -";
}

function movementVariant(value: StockMovementType) {
  if (value === "in") return "green";
  if (value === "adjustment_plus") return "blue";
  if (value === "out") return "orange";
  return "red";
}

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(parsed);
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

export function EstoquePanel({
  clinicId,
  clinicName,
  currentUserId,
  canManageStock,
  initialData
}: EstoquePanelProps) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [items, setItems] = useState<CatalogItemRow[]>(initialData.items);
  const [movements, setMovements] = useState<StockMovementRow[]>(initialData.movements);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialData.errorMessage);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [movementFilter, setMovementFilter] = useState("all");
  const [selectedItemId, setSelectedItemId] = useState("");
  const [selectedItemLabel, setSelectedItemLabel] = useState("");
  const [movementType, setMovementType] = useState<StockMovementType>("in");
  const [quantity, setQuantity] = useState("1");
  const [unitCost, setUnitCost] = useState("");
  const [reason, setReason] = useState("");
  const [referenceType, setReferenceType] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function resetMovementForm() {
    setSelectedItemId("");
    setSelectedItemLabel("");
    setMovementType("in");
    setQuantity("1");
    setUnitCost("");
    setReason("");
    setReferenceType("");
  }

  const loadData = useCallback(async (showRefreshState: boolean) => {
    if (!supabase) {
      setErrorMessage("Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.");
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

    const [itemsResult, movementsResult] = await Promise.all([
      supabase
        .from("catalog_items")
        .select("id, name, kind, sku, current_stock, track_stock, unit, is_active")
        .eq("clinic_id", clinicId)
        .eq("track_stock", true)
        .order("name", { ascending: true }),
      supabase
        .from("stock_movements")
        .select("id, movement_type, quantity, unit_cost, reason, reference_type, created_at, catalog_items(name, kind, unit)")
        .eq("clinic_id", clinicId)
        .order("created_at", { ascending: false })
        .limit(150)
    ]);

    if (itemsResult.error || movementsResult.error) {
      setErrorMessage("Não foi possível carregar o estoque.");
      setItems([]);
      setMovements([]);
    } else {
      setItems((itemsResult.data ?? []) as CatalogItemRow[]);
      setMovements((movementsResult.data ?? []) as StockMovementRow[]);
    }

    setLoading(false);
    setRefreshing(false);
  }, [clinicId, supabase]);

  useEffect(() => {
    setItems(initialData.items);
    setMovements(initialData.movements);
    setLoading(false);
    setRefreshing(false);
    setErrorMessage(initialData.errorMessage);
    setFeedbackMessage(null);
  }, [initialData.errorMessage, initialData.items, initialData.movements]);

  useEffect(() => {
    resetMovementForm();
    setSearchTerm("");
    setMovementFilter("all");
    setErrorMessage(initialData.errorMessage);
    setFeedbackMessage(null);
  }, [clinicId, initialData.errorMessage]);

  const filteredItems = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return items.filter((item) => {
      if (!term) return true;
      return [item.name, item.sku ?? "", item.kind].join(" ").toLowerCase().includes(term);
    });
  }, [items, searchTerm]);

  const filteredMovements = useMemo(() => {
    return movements.filter((movement) => movementFilter === "all" || movement.movement_type === movementFilter);
  }, [movementFilter, movements]);

  const stockItemOptions = useMemo(() => {
    return items.map((item) => ({
      value: item.id,
      label: item.name,
      description: [item.sku, item.kind === "product" ? "Produto" : "Serviço", item.unit]
        .filter(Boolean)
        .join(" • ")
    }));
  }, [items]);

  const kpis = useMemo(() => {
    const lowStockCount = items.filter((item) => toNumber(item.current_stock) <= 0).length;
    const positiveAdjustments = movements.filter((item) => item.movement_type === "in" || item.movement_type === "adjustment_plus").length;
    const negativeAdjustments = movements.filter((item) => item.movement_type === "out" || item.movement_type === "adjustment_minus").length;
    return {
      trackedItems: items.length,
      lowStockCount,
      positiveAdjustments,
      negativeAdjustments
    };
  }, [items, movements]);

  async function handleCreateMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);

    if (!supabase || !canManageStock) {
      setErrorMessage("Seu perfil não possui permissão stock.manage.");
      return;
    }

    const parsedQuantity = Number(quantity);
    const parsedUnitCost = unitCost.trim() ? Number(unitCost) : null;

    if (!selectedItemId || !Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
      setErrorMessage("Selecione um item e informe uma quantidade válida.");
      return;
    }

    if (parsedUnitCost !== null && (!Number.isFinite(parsedUnitCost) || parsedUnitCost < 0)) {
      setErrorMessage("Custo unitário inválido.");
      return;
    }

    setSubmitting(true);

    const { error } = await supabase.from("stock_movements").insert({
      clinic_id: clinicId,
      catalog_item_id: selectedItemId,
      movement_type: movementType,
      quantity: parsedQuantity,
      unit_cost: parsedUnitCost,
      reason: reason.trim() || null,
      reference_type: referenceType.trim() || null,
      created_by: currentUserId
    });

    setSubmitting(false);

    if (error) {
      setErrorMessage("Não foi possível registrar a movimentação.");
      return;
    }

    setSelectedItemId("");
    setSelectedItemLabel("");
    setMovementType("in");
    setQuantity("1");
    setUnitCost("");
    setReason("");
    setReferenceType("");
    setFeedbackMessage("Movimentação registrada com sucesso.");
    await loadData(true);
  }

  return (
    <div className={styles.page}>
      <PageHeader
        breadcrumbs={["CoVet", "Cadastros", "Estoque"]}
        title="Estoque"
        description={`Posição, ajustes e movimentações dos itens rastreados da ${clinicName}.`}
        actions={
          <Button type="button" variant="secondary" onClick={() => void loadData(true)} disabled={loading || refreshing}>
            <RefreshCw size={15} className={refreshing ? styles.spin : undefined} /> Atualizar
          </Button>
        }
      />

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      {feedbackMessage ? <p className={styles.success}>{feedbackMessage}</p> : null}

      <section className={styles.kpis}>
        <Card>
          <CardHeader title="Itens rastreados" description="Catálogo com controle de estoque." />
          <CardBody><p className={styles.kpiValue}>{kpis.trackedItems}</p></CardBody>
        </Card>
        <Card>
          <CardHeader title="Baixo estoque" description="Itens zerados ou negativos." actions={<AlertTriangle size={16} />} />
          <CardBody><p className={styles.kpiValue}>{kpis.lowStockCount}</p></CardBody>
        </Card>
        <Card>
          <CardHeader title="Entradas / ajustes +" description="Movimentos positivos no período." actions={<TrendingUp size={16} />} />
          <CardBody><p className={styles.kpiValue}>{kpis.positiveAdjustments}</p></CardBody>
        </Card>
        <Card>
          <CardHeader title="Saídas / ajustes -" description="Movimentos negativos no período." actions={<TrendingDown size={16} />} />
          <CardBody><p className={styles.kpiValue}>{kpis.negativeAdjustments}</p></CardBody>
        </Card>
      </section>

      <div className={styles.grid}>
        <CollapsibleCardSection
          title="Posição atual"
          description="Itens rastreados com saldo atual e status."
          storageKey="estoque.posicao"
        >
            <div className={styles.filters}>
              <Input id="stock-search" label="Busca" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Produto, SKU ou tipo" />
            </div>
            <DataTable
              data={filteredItems}
              totalLabel={`${filteredItems.length} item(ns)`}
              emptyMessage={loading ? "Carregando estoque..." : "Nenhum item com estoque rastreado."}
              columns={[
                { key: "name", header: "Item" },
                { key: "sku", header: "SKU", render: (row) => row.sku ?? "-" },
                { key: "kind", header: "Tipo", render: (row) => row.kind === "product" ? "Produto" : "Serviço" },
                { key: "current_stock", header: "Saldo", render: (row) => `${toNumber(row.current_stock).toFixed(3)} ${row.unit}` },
                { key: "is_active", header: "Status", render: (row) => <Badge variant={toNumber(row.current_stock) <= 0 ? "red" : "green"}>{toNumber(row.current_stock) <= 0 ? "Baixo" : "OK"}</Badge> }
              ]}
            />
        </CollapsibleCardSection>

        <Card>
          <CardHeader title="Nova movimentação" description="Entradas, saídas e ajustes manuais." actions={<Boxes size={16} />} />
          <CardBody>
            <form className={styles.formGrid} onSubmit={handleCreateMovement}>
              <AutocompleteSelect
                id="stock-item"
                label="Item"
                value={selectedItemId}
                selectedLabel={selectedItemLabel}
                onSelectedLabelChange={setSelectedItemLabel}
                onChange={setSelectedItemId}
                options={stockItemOptions}
                placeholder="Digite o nome, SKU ou tipo"
                noResultsText="Nenhum item encontrado"
                required
              />
              <Select id="stock-type" label="Movimento" value={movementType} onChange={(event) => setMovementType(event.target.value as StockMovementType)} options={[{ value: "in", label: "Entrada" }, { value: "out", label: "Saída" }, { value: "adjustment_plus", label: "Ajuste +" }, { value: "adjustment_minus", label: "Ajuste -" }]} />
              <Input id="stock-quantity" label="Quantidade" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
              <Input id="stock-unit-cost" label="Custo unitário (R$)" value={unitCost} onChange={(event) => setUnitCost(event.target.value)} placeholder="Opcional" />
              <Input id="stock-reference-type" label="Referência" value={referenceType} onChange={(event) => setReferenceType(event.target.value)} placeholder="Ex.: inventário, compra, ajuste" />
              <Textarea id="stock-reason" label="Motivo" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Contexto da movimentação" />
              <Button type="submit" disabled={!canManageStock || submitting}>{submitting ? "Salvando..." : "Registrar movimentação"}</Button>
            </form>
          </CardBody>
        </Card>
      </div>

      <CollapsibleCardSection
        title="Histórico recente"
        description="Últimas movimentações registradas no estoque."
        storageKey="estoque.historico"
      >
          <div className={styles.filters}>
            <Select id="stock-filter" label="Tipo" value={movementFilter} onChange={(event) => setMovementFilter(event.target.value)} options={[{ value: "all", label: "Todos" }, { value: "in", label: "Entrada" }, { value: "out", label: "Saída" }, { value: "adjustment_plus", label: "Ajuste +" }, { value: "adjustment_minus", label: "Ajuste -" }]} />
          </div>
          <DataTable
            data={filteredMovements}
            totalLabel={`${filteredMovements.length} movimentação(ões)`}
            emptyMessage={loading ? "Carregando movimentações..." : "Nenhuma movimentação encontrada."}
            columns={[
              { key: "movement_type", header: "Movimento", render: (row) => <Badge variant={movementVariant(row.movement_type)}>{movementLabel(row.movement_type)}</Badge> },
              { key: "catalog_items", header: "Item", render: (row) => firstRelationItem(row.catalog_items)?.name ?? "-" },
              { key: "quantity", header: "Quantidade", render: (row) => `${toNumber(row.quantity).toFixed(3)} ${firstRelationItem(row.catalog_items)?.unit ?? "un"}` },
              { key: "unit_cost", header: "Custo", render: (row) => row.unit_cost === null ? "-" : formatCurrency(toNumber(row.unit_cost)) },
              { key: "reason", header: "Motivo", render: (row) => row.reason ?? row.reference_type ?? "-" },
              { key: "created_at", header: "Quando", render: (row) => formatDate(row.created_at) }
            ]}
          />
      </CollapsibleCardSection>
    </div>
  );
}
