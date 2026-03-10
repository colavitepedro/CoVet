import { describe, expect, it } from "vitest";
import { resolveActiveClinic, type ActiveClinicOption } from "@/lib/active-clinic";

const memberships: ActiveClinicOption[] = [
  {
    clinicId: "clinic-1",
    clinicName: "Matriz",
    roleId: "role-1",
    roleName: "Admin",
    themeId: "oceano",
    activatedAt: "2026-03-01T10:00:00.000Z"
  },
  {
    clinicId: "clinic-2",
    clinicName: "Filial",
    roleId: "role-2",
    roleName: "Funcionário",
    themeId: "terracota",
    activatedAt: "2026-03-02T10:00:00.000Z"
  }
];

describe("resolveActiveClinic", () => {
  it("returns null when the user has no memberships", () => {
    expect(resolveActiveClinic([], null)).toBeNull();
  });

  it("honors the persisted clinic cookie when it matches a membership", () => {
    expect(resolveActiveClinic(memberships, "clinic-2")).toEqual(memberships[1]);
  });

  it("falls back to the first active clinic when the cookie is invalid", () => {
    expect(resolveActiveClinic(memberships, "clinic-x")).toEqual(memberships[0]);
  });
});
