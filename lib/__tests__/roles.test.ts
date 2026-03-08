import { describe, expect, it } from "vitest";
import {
  buildRoleOptions,
  filterPrimaryRoles,
  getDefaultRoleId,
  getRoleDisplayName,
  getRoleVariant,
  isLegacyRoleCode,
  sortRolesByPriority
} from "@/lib/roles";

const roles = [
  { id: "legacy", code: "FUNCIONARIO", name: "Funcionário" },
  { id: "finance", code: "FINANCEIRO", name: "Financeiro" },
  { id: "vet", code: "VETERINARIO", name: "Veterinário" },
  { id: "admin", code: "ADMIN", name: "Administrador" },
  { id: "ops", code: "RECEPCAO", name: "Recepção" }
];

describe("roles helpers", () => {
  it("normalizes role labels for the simplified UI", () => {
    expect(getRoleDisplayName("RECEPCAO", "Recepção")).toBe("Operação");
    expect(getRoleDisplayName("VETERINARIO", "Veterinário")).toBe("Clínico");
    expect(getRoleDisplayName("FUNCIONARIO", "Funcionário")).toBe("Equipe (legado)");
  });

  it("keeps legacy roles out of new-role pickers unless explicitly preserved", () => {
    expect(buildRoleOptions(sortRolesByPriority(roles)).map((option) => option.value)).toEqual([
      "admin",
      "ops",
      "vet",
      "finance"
    ]);

    expect(
      buildRoleOptions(sortRolesByPriority(roles), { preserveRoleIds: ["legacy"] }).map(
        (option) => option.value
      )
    ).toEqual(["admin", "ops", "vet", "finance", "legacy"]);
  });

  it("sorts and filters roles consistently", () => {
    expect(sortRolesByPriority(roles).map((role) => role.code)).toEqual([
      "ADMIN",
      "RECEPCAO",
      "VETERINARIO",
      "FINANCEIRO",
      "FUNCIONARIO"
    ]);

    expect(filterPrimaryRoles(sortRolesByPriority(roles)).map((role) => role.code)).toEqual([
      "ADMIN",
      "RECEPCAO",
      "VETERINARIO",
      "FINANCEIRO"
    ]);
  });

  it("resolves safe defaults and badge variants", () => {
    expect(getDefaultRoleId(sortRolesByPriority(roles))).toBe("ops");
    expect(getRoleVariant("ADMIN")).toBe("red");
    expect(getRoleVariant("BANHO_TOSA")).toBe("orange");
    expect(getRoleVariant("RECEPCAO")).toBe("blue");
    expect(isLegacyRoleCode("FUNCIONARIO")).toBe(true);
    expect(isLegacyRoleCode("ADMIN")).toBe(false);
  });
});
