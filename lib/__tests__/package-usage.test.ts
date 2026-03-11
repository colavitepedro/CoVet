import { describe, expect, it } from "vitest";

import {
  formatPackageConsumptionFeedback,
  formatPackageUsageSummary,
  normalizePackageUsageItems
} from "@/lib/package-usage";

describe("package usage helpers", () => {
  it("normalizes the structured package usage payload", () => {
    expect(
      normalizePackageUsageItems({
        package_usage_items: [
          {
            packageItemId: "item-a",
            packageItemLabel: "Banho",
            quantity: "1"
          },
          {
            packageItemId: "item-b",
            packageItemLabel: "Tosa",
            quantity: 2
          }
        ]
      })
    ).toEqual([
      { packageItemId: "item-a", packageItemLabel: "Banho", quantity: 1 },
      { packageItemId: "item-b", packageItemLabel: "Tosa", quantity: 2 }
    ]);
  });

  it("falls back to the legacy single-item fields", () => {
    expect(
      normalizePackageUsageItems({
        package_item_id: "item-a",
        package_item_label: "Consulta",
        package_usage_quantity: "3"
      })
    ).toEqual([{ packageItemId: "item-a", packageItemLabel: "Consulta", quantity: 3 }]);
  });

  it("formats the usage summary and feedback with pluralization", () => {
    expect(
      formatPackageUsageSummary([
        { packageItemId: "item-a", packageItemLabel: "Banho", quantity: 1 },
        { packageItemId: "item-b", packageItemLabel: "Tosa", quantity: 2 }
      ])
    ).toBe("Banho (1) | Tosa (2)");

    expect(formatPackageConsumptionFeedback(1)).toBe("O item do pacote foi consumido.");
    expect(formatPackageConsumptionFeedback(2)).toBe("Os itens do pacote foram consumidos.");
  });
});
