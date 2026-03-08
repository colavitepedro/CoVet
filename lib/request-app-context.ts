import { cookies } from "next/headers";
import { ACTIVE_CLINIC_COOKIE, type ActiveClinicOption, resolveActiveClinic } from "@/lib/active-clinic";
import {
  hasAnyPermission,
  hasPermission,
  normalizePermissionCodes,
  resolveEffectivePermissionCodes
} from "@/lib/permissions";
import { getRoleDisplayName } from "@/lib/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isMissingRelationError } from "@/lib/supabase-errors";

type SupabaseRelation<T> = T | T[] | null;

interface MembershipRow {
  clinic_id: string;
  role_id: string;
  activated_at: string | null;
  invited_email?: string | null;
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

export interface RequestAppContext {
  userId: string;
  userEmail: string;
  activeMembership: ActiveClinicOption;
  memberships: ActiveClinicOption[];
  permissions: string[];
  hasPermission: (code: string) => boolean;
  hasAnyPermission: (codes: readonly string[]) => boolean;
}

export async function getRequestAppContext(): Promise<RequestAppContext | null> {
  const supabase = createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const membershipsResult = await supabase
    .from("clinic_memberships")
    .select("clinic_id, role_id, activated_at, invited_email, clinics(name, theme_id), roles(name, code)")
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
    return null;
  }

  const activeMembership = resolveActiveClinic(
    memberships,
    cookies().get(ACTIVE_CLINIC_COOKIE)?.value ?? null
  );

  if (!activeMembership) {
    return null;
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
    activeMembership,
    memberships,
    permissions,
    hasPermission: (code: string) => hasPermission(permissions, code),
    hasAnyPermission: (codes: readonly string[]) => hasAnyPermission(permissions, codes)
  };
}
