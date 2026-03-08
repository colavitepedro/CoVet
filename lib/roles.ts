export interface RoleLike {
  id: string;
  code: string;
  name: string;
}

export const CORE_ROLE_CODES = [
  "ADMIN",
  "RECEPCAO",
  "VETERINARIO",
  "BANHO_TOSA",
  "FINANCEIRO"
] as const;

export const LEGACY_ROLE_CODES = ["FUNCIONARIO", "ESTAGIARIO"] as const;

export const SUPPORTED_ROLE_CODES = [...CORE_ROLE_CODES, ...LEGACY_ROLE_CODES] as const;

const ROLE_PRIORITY: Record<string, number> = {
  ADMIN: 0,
  RECEPCAO: 1,
  VETERINARIO: 2,
  BANHO_TOSA: 3,
  FINANCEIRO: 4,
  FUNCIONARIO: 5,
  ESTAGIARIO: 6
};

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrador",
  RECEPCAO: "Operação",
  VETERINARIO: "Clínico",
  BANHO_TOSA: "Banho e tosa",
  FINANCEIRO: "Financeiro",
  FUNCIONARIO: "Equipe (legado)",
  ESTAGIARIO: "Estágio (legado)"
};

export function isLegacyRoleCode(code: string | null | undefined) {
  return code === "FUNCIONARIO" || code === "ESTAGIARIO";
}

export function getRoleDisplayName(code: string | null | undefined, fallbackName?: string | null) {
  if (code && ROLE_LABELS[code]) {
    return ROLE_LABELS[code];
  }

  const normalizedFallback = fallbackName?.trim();
  if (normalizedFallback) {
    return normalizedFallback;
  }

  return "Usuário";
}

export function getRoleVariant(code: string | null | undefined) {
  if (code === "ADMIN") return "red" as const;
  if (code === "BANHO_TOSA" || code === "ESTAGIARIO") return "orange" as const;
  return "blue" as const;
}

export function sortRolesByPriority<T extends { code: string; name: string }>(roles: T[]) {
  return [...roles].sort((a, b) => {
    const diff = (ROLE_PRIORITY[a.code] ?? 99) - (ROLE_PRIORITY[b.code] ?? 99);
    if (diff !== 0) {
      return diff;
    }

    return getRoleDisplayName(a.code, a.name).localeCompare(getRoleDisplayName(b.code, b.name));
  });
}

interface BuildRoleOptionsInput {
  includeLegacy?: boolean;
  preserveRoleIds?: readonly string[];
}

export function buildRoleOptions<T extends RoleLike>(
  roles: T[],
  { includeLegacy = false, preserveRoleIds = [] }: BuildRoleOptionsInput = {}
) {
  const preservedIds = new Set(preserveRoleIds);

  return roles
    .filter((role) => includeLegacy || !isLegacyRoleCode(role.code) || preservedIds.has(role.id))
    .map((role) => ({
      value: role.id,
      label: getRoleDisplayName(role.code, role.name)
    }));
}

export function getDefaultRoleId(roles: RoleLike[]) {
  return (
    roles.find((role) => role.code === "RECEPCAO")?.id ??
    roles.find((role) => role.code !== "ADMIN" && !isLegacyRoleCode(role.code))?.id ??
    roles.find((role) => role.code !== "ADMIN")?.id ??
    roles[0]?.id ??
    ""
  );
}

export function filterPrimaryRoles<T extends RoleLike>(roles: T[]) {
  return roles.filter((role) => !isLegacyRoleCode(role.code));
}
