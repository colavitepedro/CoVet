export type CatalogKind = "product" | "service" | "grooming";
export type GroomingCatalogKind = "bath" | "trim" | "bath_trim";

type BadgeVariant = "blue" | "green" | "orange" | "red" | "gray";

export function isCatalogKind(value: string): value is CatalogKind {
  return value === "product" || value === "service" || value === "grooming";
}

export function isGroomingCatalogKind(value: string): value is GroomingCatalogKind {
  return value === "bath" || value === "trim" || value === "bath_trim";
}

export function catalogKindLabel(kind: CatalogKind) {
  if (kind === "product") return "Produto";
  if (kind === "service") return "Clínica";
  return "Banho e Tosa";
}

export function catalogKindBadgeVariant(kind: CatalogKind): BadgeVariant {
  if (kind === "product") return "blue";
  if (kind === "service") return "orange";
  return "green";
}

export function isStockTrackedCatalogKind(kind: CatalogKind) {
  return kind === "product";
}

export function groomingCatalogKindLabel(kind: GroomingCatalogKind) {
  if (kind === "bath") return "Banho";
  if (kind === "trim") return "Tosa";
  return "Banho e Tosa";
}

export function describeCatalogItemKind(
  kind: CatalogKind,
  groomingKind?: GroomingCatalogKind | null
) {
  if (kind !== "grooming") {
    return catalogKindLabel(kind);
  }

  if (!groomingKind) {
    return "Banho e Tosa";
  }

  return `Banho e Tosa - ${groomingCatalogKindLabel(groomingKind)}`;
}

export function isCatalogBackedQuoteItemType(value: string) {
  return value === "product" || value === "service" || value === "grooming";
}

export function isAllowedGroomingCatalogKind(
  itemKind: GroomingCatalogKind | null | undefined,
  selectionKind: "bath" | "trim"
) {
  if (!itemKind) return false;
  if (selectionKind === "bath") {
    return itemKind === "bath" || itemKind === "bath_trim";
  }
  return itemKind === "trim" || itemKind === "bath_trim";
}

export function supportedGroomingCatalogKinds(selectionKind: "bath" | "trim") {
  return selectionKind === "bath" ? (["bath", "bath_trim"] as const) : (["trim", "bath_trim"] as const);
}
