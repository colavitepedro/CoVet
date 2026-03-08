import { describe, expect, it } from "vitest";
import {
  groupPermissionDefinitions,
  hasAnyPermission,
  hasPermission,
  normalizePermissionCodes,
  permissionDefinitions
} from "@/lib/permissions";

describe("permissions helpers", () => {
  it("normalizes duplicate and blank permission codes", () => {
    expect(normalizePermissionCodes([" quotes.read ", "", null, "quotes.read", "stock.read"]))
      .toEqual(["quotes.read", "stock.read"]);
  });

  it("checks direct and composite capabilities", () => {
    const permissions = ["quotes.read", "stock.read", "audit.read"];

    expect(hasPermission(permissions, "stock.read")).toBe(true);
    expect(hasPermission(permissions, "users.manage")).toBe(false);
    expect(hasAnyPermission(permissions, ["users.manage", "audit.read"])).toBe(true);
    expect(hasAnyPermission(permissions, ["users.manage", "clinic.manage"])).toBe(false);
  });

  it("keeps stock and audit permissions in the registry", () => {
    const grouped = groupPermissionDefinitions(permissionDefinitions);
    const codes = grouped.flatMap((group) => group.items.map((item) => item.code));

    expect(codes).toContain("stock.manage");
    expect(codes).toContain("audit.read");
  });
});
