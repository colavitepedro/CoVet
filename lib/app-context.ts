import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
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

interface AppPageContextState {
  context: AppPageContext | null;
  redirectTo: "/login" | "/aguardando-aprovacao" | null;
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

  return "Usu\u00e1rio respons\u00e1vel";
}

const loadAppPageContextState = cache(async (): Promise<AppPageContextState> => {
  const supabase = createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      context: null,
      redirectTo: "/login"
    };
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
      clinicName: firstRelationItem(membership.clinics)?.name ?? "Cl\u00ednica sem nome",
      roleName: getRoleDisplayName(role?.code, role?.name),
      themeId: firstRelationItem(membership.clinics)?.theme_id ?? "oceano"
    };
  });

  if (memberships.length === 0) {
    return {
      context: null,
      redirectTo: "/aguardando-aprovacao"
    };
  }

  const cookieStore = cookies();
  const activeMembership = resolveActiveClinic(
    memberships,
    cookieStore.get(ACTIVE_CLINIC_COOKIE)?.value ?? null
  );

  if (!activeMembership) {
    return {
      context: null,
      redirectTo: "/aguardando-aprovacao"
    };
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
    context: {
      userId: user.id,
      userEmail: user.email ?? "usuario@covet.local",
      userDisplayName: resolveUserDisplayName(user),
      activeMembership,
      memberships,
      permissions,
      hasPermission: (code: string) => hasPermission(permissions, code),
      hasAnyPermission: (codes: readonly string[]) => hasAnyPermission(permissions, codes)
    },
    redirectTo: null
  };
});

export async function getOptionalAppPageContext() {
  const state = await loadAppPageContextState();
  return state.context;
}

export async function getAppPageContext(): Promise<AppPageContext> {
  const state = await loadAppPageContextState();

  if (state.redirectTo) {
    redirect(state.redirectTo);
  }

  return state.context as AppPageContext;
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
