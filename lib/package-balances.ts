import type { CatalogKind, GroomingCatalogKind } from "@/lib/catalog";

export type CustomerPackageStatus = "active" | "paused" | "completed" | "cancelled";

export interface CustomerPackageBalanceRow {
  customer_package_id: string;
  package_id: string;
  package_name: string;
  package_code: string | null;
  pet_id: string | null;
  pet_name: string | null;
  package_item_id: string;
  catalog_item_id: string;
  item_name: string;
  item_kind: CatalogKind;
  grooming_service_kind: GroomingCatalogKind | null;
  included_quantity: number | string;
  used_quantity: number | string;
  remaining_quantity: number | string;
  unit_price: number | string;
  status: CustomerPackageStatus;
  start_date: string;
  expires_at: string | null;
}

export interface GroupedCustomerPackageBalanceItem {
  packageItemId: string;
  catalogItemId: string;
  itemName: string;
  itemKind: CatalogKind;
  groomingServiceKind: GroomingCatalogKind | null;
  includedQuantity: number;
  usedQuantity: number;
  remainingQuantity: number;
  unitPrice: number;
}

export interface GroupedCustomerPackageBalance {
  customerPackageId: string;
  packageId: string;
  packageName: string;
  packageCode: string | null;
  petId: string | null;
  petName: string | null;
  status: CustomerPackageStatus;
  startDate: string;
  expiresAt: string | null;
  items: GroupedCustomerPackageBalanceItem[];
}

export function toPackageBalanceNumber(value: number | string | null | undefined) {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }
  return 0;
}

export function formatPackageQuantity(value: number) {
  if (Number.isInteger(value)) {
    return String(value);
  }
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3
  });
}

export function packageDisplayName(group: GroupedCustomerPackageBalance) {
  return group.packageCode
    ? `${group.packageName} (${group.packageCode})`
    : group.packageName;
}

export function groupCustomerPackageBalances(rows: CustomerPackageBalanceRow[]) {
  const groups = new Map<string, GroupedCustomerPackageBalance>();

  for (const row of rows) {
    const existing = groups.get(row.customer_package_id);
    const nextItem: GroupedCustomerPackageBalanceItem = {
      packageItemId: row.package_item_id,
      catalogItemId: row.catalog_item_id,
      itemName: row.item_name,
      itemKind: row.item_kind,
      groomingServiceKind: row.grooming_service_kind,
      includedQuantity: toPackageBalanceNumber(row.included_quantity),
      usedQuantity: toPackageBalanceNumber(row.used_quantity),
      remainingQuantity: toPackageBalanceNumber(row.remaining_quantity),
      unitPrice: toPackageBalanceNumber(row.unit_price)
    };

    if (existing) {
      existing.items.push(nextItem);
      continue;
    }

    groups.set(row.customer_package_id, {
      customerPackageId: row.customer_package_id,
      packageId: row.package_id,
      packageName: row.package_name,
      packageCode: row.package_code,
      petId: row.pet_id,
      petName: row.pet_name,
      status: row.status,
      startDate: row.start_date,
      expiresAt: row.expires_at,
      items: [nextItem]
    });
  }

  return Array.from(groups.values()).sort((left, right) => {
    const packageOrder = packageDisplayName(left).localeCompare(packageDisplayName(right), "pt-BR");
    if (packageOrder !== 0) {
      return packageOrder;
    }
    return (left.petName ?? "").localeCompare(right.petName ?? "", "pt-BR");
  });
}

export function formatPackageBalanceSummary(group: GroupedCustomerPackageBalance) {
  if (group.items.length === 0) {
    return "Sem saldo disponível";
  }

  return group.items
    .map(
      (item) =>
        `${item.itemName}: ${formatPackageQuantity(item.remainingQuantity)}/${formatPackageQuantity(
          item.includedQuantity
        )}`
    )
    .join(" | ");
}

export function formatPackageItemBalanceLabel(item: GroupedCustomerPackageBalanceItem) {
  return `${item.itemName} - saldo ${formatPackageQuantity(item.remainingQuantity)}/${formatPackageQuantity(
    item.includedQuantity
  )}`;
}
