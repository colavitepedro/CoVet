import { describe, expect, it } from "vitest";
import {
  groupPermissionDefinitions,
  hasAnyPermission,
  hasPermission,
  normalizePermissionCodes,
  permissionDefinitions,
  resolveEffectivePermissionCodes,
  resolvePermissionEnabled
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

  it("applies clinic overrides on top of base role permissions", () => {
    expect(
      resolveEffectivePermissionCodes(
        ["quotes.read", "quotes.write", "users.manage"],
        [
          { code: "quotes.write", enabled: false },
          { code: "audit.read", enabled: true }
        ]
      )
    ).toEqual(["quotes.read", "users.manage", "audit.read"]);
  });

  it("prefers the clinic override state when available", () => {
    expect(resolvePermissionEnabled(true, undefined)).toBe(true);
    expect(resolvePermissionEnabled(true, false)).toBe(false);
    expect(resolvePermissionEnabled(false, true)).toBe(true);
  });
});
