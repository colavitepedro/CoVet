import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { ACTIVE_CLINIC_COOKIE, type ActiveClinicOption, resolveActiveClinic } from "./active-clinic";
import {
  hasAnyPermission,
  hasPermission,
  normalizePermissionCodes,
  resolveEffectivePermissionCodes
} from "./permissions";
import { getRoleDisplayName } from "./roles";
import { createSupabaseServerClient } from "./supabase/server";
import { isMissingRelationError } from "./supabase-errors";

type SupabaseRelation<T> = T | T[] | null;

interface MembershipRow {
  clinic_id: string;
  role_id: string;
  activated_at: string | null;
  clinics: SupabaseRelation<{ name: string | null; theme_id?: string | null }>;
  roles: SupabaseRelation<{ name: string | null; code: string | null }>;
}

interface RolePermissionRow {
  permissions: SupabaseRelation<{ code: string | null }>;
}

interface ClinicRolePermissionRow {
  is_enabled: boolean | null;
  permissions: SupabaseRelation<{ code: string | null }>;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) {
    return null;
  }

  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value;
}

export interface AppPageContext {
  userId: string;
  userEmail: string;
  userDisplayName: string;
  activeMembership: ActiveClinicOption;
  memberships: ActiveClinicOption[];
  permissions: string[];
  hasPermission: (code: string) => boolean;
  hasAnyPermission: (codes: readonly string[]) => boolean;
}

function normalizeOptionalText(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function titleCaseIdentifier(value: string) {
  const normalized = value
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return null;
  }

  return normalized
    .split(" ")
    .map((part) => (part.length <= 2 ? part.toUpperCase() : `${part[0].toUpperCase()}${part.slice(1)}`))
    .join(" ");
}

function resolveUserDisplayName(user: { email?: string | null; user_metadata?: Record<string, unknown> | null }) {
  const metadata = user.user_metadata ?? {};
  const metadataName =
    normalizeOptionalText(metadata.full_name) ??
    normalizeOptionalText(metadata.name) ??
    normalizeOptionalText(metadata.display_name);

  if (metadataName) {
    return metadataName;
  }

  if (user.email) {
    return titleCaseIdentifier(user.email.split("@")[0]) ?? user.email;
  }

  return "Usuário responsável";
}

export async function getAppPageContext(): Promise<AppPageContext> {
  const supabase = createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const membershipsResult = await supabase
    .from("clinic_memberships")
    .select("clinic_id, role_id, activated_at, clinics(name, theme_id), roles(name, code)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("activated_at", { ascending: false });

  const membershipRows = (membershipsResult.data ?? []) as MembershipRow[];
  const memberships = membershipRows.map((membership) => {
    const role = firstRelationItem(membership.roles);

    return {
      clinicId: membership.clinic_id,
      roleId: membership.role_id,
      roleCode: role?.code ?? "USER",
      activatedAt: membership.activated_at,
      clinicName: firstRelationItem(membership.clinics)?.name ?? "Clínica sem nome",
      roleName: getRoleDisplayName(role?.code, role?.name),
      themeId: firstRelationItem(membership.clinics)?.theme_id ?? "oceano"
    };
  });

  if (memberships.length === 0) {
    redirect("/aguardando-aprovacao");
  }

  const cookieStore = cookies();
  const activeMembership = resolveActiveClinic(
    memberships,
    cookieStore.get(ACTIVE_CLINIC_COOKIE)?.value ?? null
  );

  if (!activeMembership) {
    redirect("/aguardando-aprovacao");
  }

  const [rolePermissionsResult, clinicRolePermissionsResult] = await Promise.all([
    supabase.from("role_permissions").select("permissions(code)").eq("role_id", activeMembership.roleId),
    supabase
      .from("clinic_role_permissions")
      .select("is_enabled, permissions(code)")
      .eq("clinic_id", activeMembership.clinicId)
      .eq("role_id", activeMembership.roleId)
  ]);

  const basePermissions = normalizePermissionCodes(
    (rolePermissionsResult.data ?? []).map((row) => {
      const permission = firstRelationItem((row as RolePermissionRow).permissions);
      return permission?.code ?? null;
    })
  );

  const permissionOverrides = clinicRolePermissionsResult.error
    ? []
    : (clinicRolePermissionsResult.data ?? []).map((row) => {
        const permission = firstRelationItem((row as ClinicRolePermissionRow).permissions);
        return {
          code: permission?.code ?? null,
          enabled: (row as ClinicRolePermissionRow).is_enabled
        };
      });

  const permissions =
    clinicRolePermissionsResult.error &&
    !isMissingRelationError(clinicRolePermissionsResult.error, ["clinic_role_permissions"])
      ? basePermissions
      : resolveEffectivePermissionCodes(basePermissions, permissionOverrides);

  return {
    userId: user.id,
    userEmail: user.email ?? "usuario@covet.local",
    userDisplayName: resolveUserDisplayName(user),
    activeMembership,
    memberships,
    permissions,
    hasPermission: (code: string) => hasPermission(permissions, code),
    hasAnyPermission: (codes: readonly string[]) => hasAnyPermission(permissions, codes)
  };
}

export async function requireAppPageContext(requiredPermissions?: readonly string[]) {
  const context = await getAppPageContext();

  if (
    requiredPermissions &&
    requiredPermissions.length > 0 &&
    !context.hasAnyPermission(requiredPermissions)
  ) {
    redirect("/dashboard");
  }

  return context;
}
