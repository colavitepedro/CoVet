import { formatPackageQuantity, toPackageBalanceNumber } from "@/lib/package-balances";

export interface PackageUsageItem {
  packageItemId: string;
  packageItemLabel: string | null;
  quantity: number;
}

interface PackageUsageSource {
  package_usage_items?:
    | Array<{
        packageItemId?: string | null;
        packageItemLabel?: string | null;
        quantity?: number | string | null;
      }>
    | null;
  package_item_id?: string | null;
  package_item_label?: string | null;
  package_usage_quantity?: number | string | null;
}

export function normalizePackageUsageItems(source: PackageUsageSource): PackageUsageItem[] {
  if (Array.isArray(source.package_usage_items) && source.package_usage_items.length > 0) {
    return source.package_usage_items.flatMap((item) => {
      const packageItemId = typeof item?.packageItemId === "string" ? item.packageItemId.trim() : "";
      if (!packageItemId) {
        return [];
      }

      const quantity = toPackageBalanceNumber(item?.quantity);
      if (quantity <= 0) {
        return [];
      }

      return [
        {
          packageItemId,
          packageItemLabel:
            typeof item?.packageItemLabel === "string" && item.packageItemLabel.trim()
              ? item.packageItemLabel.trim()
              : null,
          quantity
        } satisfies PackageUsageItem
      ];
    });
  }

  if (!source.package_item_id) {
    return [];
  }

  return [
    {
      packageItemId: source.package_item_id,
      packageItemLabel: source.package_item_label ?? null,
      quantity: toPackageBalanceNumber(source.package_usage_quantity) || 1
    }
  ];
}

export function formatPackageUsageSummary(items: PackageUsageItem[]) {
  return items
    .map((item) => {
      const label = item.packageItemLabel?.trim() || "Item do pacote";
      return `${label} (${formatPackageQuantity(item.quantity)})`;
    })
    .join(" | ");
}

export function formatPackageConsumptionFeedback(count: number | null | undefined) {
  return (count ?? 0) > 1
    ? "Os itens do pacote foram consumidos."
    : "O item do pacote foi consumido.";
}
